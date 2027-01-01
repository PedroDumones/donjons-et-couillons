"""Sauvegarde logique Donjons & Couillons. Linux, Python 3.11+, PostgreSQL, age."""
import argparse
import datetime as dt
import getpass
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess as sp
import sys
import tarfile
import tempfile
import urllib.parse
import urllib.request

HOME = Path.home() / "dc-coffre"
CONFIG = HOME / "dc-source.json"
APP = "nspname='public' OR left(nspname,3)='dc_'"
AUTH = ("users", "identities", "mfa_factors")
LOCAL = "http://127.0.0.1:54321/storage/v1"
CATALOG = """
SELECT json_build_object(
 'buckets',(SELECT coalesce(json_agg(b ORDER BY id),'[]') FROM storage.buckets b),
 'objects',(SELECT coalesce(json_agg(jsonb_build_object(
   'bucket',bucket_id,'name',name,'version',version,'metadata',metadata,
   'owner',owner_id,'custom',user_metadata) ORDER BY bucket_id,name),'[]') FROM storage.objects),
 'extensions',(SELECT json_object_agg(extname,extversion) FROM pg_extension),
 'auth',(SELECT json_build_array((SELECT count(*) FROM auth.users),
    (SELECT count(*) FROM auth.identities),(SELECT count(*) FROM auth.mfa_factors))),
 'schemas',(SELECT json_agg(nspname ORDER BY nspname) FROM pg_namespace WHERE """+APP+"""))
"""
# Inclure les règles du jeu sur les tables fournies par Supabase sans recopier
# les tables système, les sessions de connexion ou les lignes storage.objects.
EXTRAS = """
SELECT pg_get_triggerdef(t.oid)||';'
FROM pg_trigger t JOIN pg_proc f ON f.oid=t.tgfoid
JOIN pg_namespace n ON n.oid=f.pronamespace
WHERE NOT t.tgisinternal AND (""" + APP + """)
AND t.tgrelid IN ('auth.users'::regclass,'storage.objects'::regclass,'storage.buckets'::regclass);
SELECT format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s %s %s;',
 policyname,schemaname,tablename,permissive,cmd,
 (SELECT string_agg(CASE WHEN r='public' THEN 'PUBLIC' ELSE quote_ident(r) END,',') FROM unnest(roles) r),
 coalesce('USING ('||qual||')',''),coalesce('WITH CHECK ('||with_check||')',''))
FROM pg_policies WHERE (schemaname='storage' AND tablename IN ('objects','buckets'))
OR (schemaname='realtime' AND tablename='messages');
SELECT format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.%I;',schemaname,tablename)
FROM pg_publication_tables WHERE pubname='supabase_realtime' AND schemaname='public';
"""


class Refus(ValueError):
    pass


def require(ok, message):
    if not ok:
        raise Refus(message)


def private(path):
    resolved = path.resolve()
    require(not path.is_symlink() and not any((p/'.git').exists() for p in (resolved,*resolved.parents)),
            "Emplacement interdit dans Git ou lien symbolique.")
    st = path.stat()
    require(st.st_uid == os.getuid() and not st.st_mode & 0o077, "Vérifier propriétaire et droits privés.")


def init():
    require(not CONFIG.exists(), "Configuration déjà présente.")
    ref = input("Référence du projet source : ").strip()
    host = input("Hôte PostgreSQL direct ou pooler de session (port 5432) : ").strip()
    recipient = input("Clé PUBLIQUE age (age1…) : ").strip()
    cfg = dict(ref=ref,host=host,recipient=recipient,password=getpass.getpass("Mot de passe PostgreSQL : "),
               key=getpass.getpass("Clé secrète Storage (sb_secret_ ou service_role) : "))
    source(cfg)
    with CONFIG.open('x') as out:
        json.dump(cfg,out)


def source(c):
    ref,host = c['ref'],c['host']
    require(re.fullmatch('[a-z0-9]{20}',ref) and
            (host==f'db.{ref}.supabase.co' or re.fullmatch(r'[a-z0-9-]+\.pooler\.supabase\.com',host)),
            "Source Supabase ou référence invalide.")
    require(c['recipient'].startswith('age1') and c['password'] and c['key'], "Configuration incomplète.")
    user = 'postgres' if host.startswith('db.') else 'postgres.'+ref
    env = postgres(host,5432,user,c['password'])
    env.update(PGSSLMODE='verify-full',PGSSLROOTCERT=c.get('ca','system'),
               PGOPTIONS='-c default_transaction_read_only=on')
    return env, f'https://{ref}.supabase.co/storage/v1'


def postgres(host,port,user,password):
    return dict(PATH=os.environ['PATH'],HOME=str(Path.home()),PGHOST=host,PGPORT=str(port),
                PGDATABASE='postgres',PGUSER=user,PGPASSWORD=password,PGCONNECT_TIMEOUT='15',
                PGCLIENTENCODING='UTF8')


def run(env,*args,**kwargs):
    # Ne jamais envoyer les lignes SQL ni le détail des erreurs aux journaux.
    return sp.run(args,env=env,check=True,stderr=sp.DEVNULL,**kwargs)


def query(env,sql):
    return run(env,'psql','-XqAtw','-v','ON_ERROR_STOP=1',input=sql.encode(),stdout=sp.PIPE).stdout.decode().strip()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*args):
        return None


def storage(url,key,path,data=None,mime='application/json',custom=None):
    headers={'apikey':key,'Content-Type':mime}
    if not key.startswith('sb_secret_'):
        headers['Authorization']='Bearer '+key
    if custom:
        import base64
        headers['x-metadata']=base64.b64encode(json.dumps(custom).encode()).decode()
    request=urllib.request.Request(url+'/'+path,data,headers)
    return urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect()).open(request,timeout=90)


def object_path(row):
    parts=[row['bucket'],*row['name'].split('/')]
    require(all(p not in ('','.','..') for p in parts),'Chemin Storage invalide.')
    return '/'.join(urllib.parse.quote(p,safe='') for p in parts)


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def counts(env):
    sql=query(env,"""SELECT format('SELECT %L,count(*) FROM %I.%I;',n.nspname||'.'||c.relname,n.nspname,c.relname)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind='r' AND ("""+APP+""") ORDER BY n.nspname,c.relname""")
    return query(env,sql)


def export(env,url,key,folder):
    meta=json.loads(query(env,CATALOG))
    schemas=meta['schemas']
    require('public' in schemas and all(re.fullmatch('[a-z0-9_]+',s) for s in schemas),'Schéma inattendu.')
    meta['rows']=counts(env)
    meta['version']=query(env,'SHOW server_version')
    meta['origin']=env['PGHOST']
    # Un seul instantané pour le jeu. Ne pas modifier le projet pendant la copie
    # des comptes et fichiers, qui ne partagent pas cet instantané.
    run(env,'pg_dump','-w','-Fc','--no-publications','--no-subscriptions',
        *['--schema='+s for s in schemas],'-f',folder/'jeu.dump')
    for table in AUTH:
        run(env,'pg_dump','-w','--data-only','--column-inserts','--table=auth.'+table,
            '-f',folder/(table+'.sql'))
    (folder/'liaisons.sql').write_text(query(env,EXTRAS)+'\n')
    for i,row in enumerate(meta['objects']):
        path=folder/f'objet-{i}'
        with storage(url,key,'object/authenticated/'+object_path(row)) as response,path.open('xb') as out:
            shutil.copyfileobj(response,out)
        size=(row['metadata'] or {}).get('size')
        require(size is None or path.stat().st_size==int(size),'Taille Storage incorrecte.')
    after=json.loads(query(env,CATALOG))
    require(all(meta[k]==v for k,v in after.items()) and counts(env)==meta['rows'],
            'Projet modifié pendant la copie. Recommencer au calme.')
    meta['sha256']={p.name:digest(p) for p in folder.iterdir()}
    (folder/'dc-manifest.json').write_text(json.dumps(meta))
    return meta


def pack(folder,recipient,dest):
    with tempfile.TemporaryDirectory(dir=dest.parent) as tmp:
        result=Path(tmp)/'sealed'
        with sp.Popen(['age','-r',recipient,'-o',result],stdin=sp.PIPE) as age:
            with age.stdin,tarfile.open(fileobj=age.stdin,mode='w|') as archive:
                for p in folder.iterdir():
                    archive.add(p,arcname=p.name)
            require(age.wait()==0,'Chiffrement impossible.')
        os.link(result,dest)  # Publication atomique sans remplacer une copie existante.


def unpack(archive,identity,folder):
    private(identity)
    with sp.Popen(['age','-d','-i',identity,archive],stdout=sp.PIPE) as age:
        with age.stdout,tarfile.open(fileobj=age.stdout,mode='r|') as tar:
            for entry in tar:
                require(entry.isfile() and re.fullmatch(r'[a-z0-9_-]+(?:\.[a-z]+)?',entry.name),
                        'Entrée inattendue.')
                with (folder/entry.name).open('xb') as out:
                    shutil.copyfileobj(tar.extractfile(entry),out)
            while age.stdout.read(65536):
                pass
        require(age.wait()==0,'Échec du déchiffrement.')
    meta=json.loads((folder/'dc-manifest.json').read_text())
    actual={p.name:digest(p) for p in folder.iterdir() if p.name!='dc-manifest.json'}
    require(actual==meta['sha256'],'Empreintes incorrectes.')
    return meta


def restore(env,url,key,folder,meta):
    require(env['PGHOST']=='127.0.0.1' and meta['origin']!=env['PGHOST'] and url==LOCAL,
            "Seule une nouvelle cible locale est permise.")
    empty=query(env,"""SELECT NOT EXISTS(SELECT FROM auth.users)
      AND NOT EXISTS(SELECT FROM storage.buckets) AND NOT EXISTS(SELECT FROM storage.objects)
      AND NOT EXISTS(SELECT FROM pg_namespace WHERE left(nspname,3)='dc_')
      AND NOT EXISTS(SELECT FROM pg_class WHERE relnamespace='public'::regnamespace
         AND relkind IN ('r','p','v','m','S'))
      AND NOT EXISTS(SELECT FROM pg_proc WHERE pronamespace='public'::regnamespace
         AND NOT EXISTS(SELECT FROM pg_depend WHERE classid='pg_proc'::regclass
             AND objid=pg_proc.oid AND deptype='e'))""")
    require(empty=='t','Cible non vide. Arrêt sans écriture.')
    target=json.loads(query(env,CATALOG))
    require(set(meta['extensions'])<=set(target['extensions']),'Extensions manquantes sur la cible.')
    require(query(env,'SHOW server_version').split('.')[0]==meta['version'].split('.')[0],
            'Version majeure de PostgreSQL différente.')
    with storage(url,key,'bucket') as response:
        require(json.load(response)==[],'Storage cible non vide.')
    toc=run(env,'pg_restore','-l',folder/'jeu.dump',stdout=sp.PIPE).stdout.decode()
    listing=folder/'liste'
    listing.write_text(''.join(line for line in toc.splitlines(True) if ' SCHEMA - public ' not in line))
    # Les rôles, auth, storage, realtime et le schéma public proviennent du Supabase vierge.
    run(env,'pg_restore','--no-owner','--exit-on-error','-L',listing,'-f',folder/'jeu.sql',folder/'jeu.dump')
    psql=['psql','-Xqw','-v','ON_ERROR_STOP=1','-1']
    run(env,*psql,*['-f'+str(folder/(t+'.sql')) for t in (*AUTH,'jeu')],stdout=sp.DEVNULL)
    for bucket in meta['buckets']:
        doc={k:bucket[k] for k in ('id','name','public','file_size_limit','allowed_mime_types')
             if bucket.get(k) is not None}
        with storage(url,key,'bucket',json.dumps(doc).encode()):
            pass
    for i,row in enumerate(meta['objects']):
        path=object_path(row)
        mime=(row['metadata'] or {}).get('mimetype','application/octet-stream')
        with storage(url,key,'object/'+path,(folder/f'objet-{i}').read_bytes(),mime,row['custom']):
            pass
        with storage(url,key,'object/authenticated/'+path) as response:
            require(hashlib.file_digest(response,'sha256').hexdigest()==meta['sha256'][f'objet-{i}'],
                    'Contenu Storage différent.')
    run(env,*psql,'-f',folder/'liaisons.sql',stdout=sp.DEVNULL)
    check=json.loads(query(env,CATALOG))
    require(check['auth']==meta['auth'] and counts(env)==meta['rows'],'Comptages différents.')
    require({x['id'] for x in check['buckets']}=={x['id'] for x in meta['buckets']}
            and {object_path(x) for x in check['objects']}=={object_path(x) for x in meta['objects']},
            'Inventaire Storage différent.')
    changed=sum(x['owner']!=y['owner'] for x,y in zip(meta['objects'],check['objects']))
    print('Propriétaires Storage à contrôler ou réattribuer :',changed)


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['init','copier','verifier','restaurer-local'])
    parser.add_argument('--archive',type=Path)
    parser.add_argument('--identite',type=Path)
    args=parser.parse_args()
    HOME.mkdir(mode=0o700,exist_ok=True)
    private(HOME)
    if args.action=='init':
        init()
        return
    with tempfile.TemporaryDirectory(dir=HOME) as tmp:
        folder=Path(tmp)
        if args.action=='copier':
            private(CONFIG)
            cfg=json.loads(CONFIG.read_text())
            env,url=source(cfg)
            print('Lecture du projet et de Storage…',flush=True)
            meta=export(env,url,cfg['key'],folder)
            name=dt.datetime.now(dt.timezone.utc).strftime('dc-%Y%m%d-%H%M%SZ.age')
            pack(folder,cfg['recipient'],HOME/name)
            print('Archive chiffrée :',name)
        else:
            require(args.archive and args.identite,'Indiquer --archive et --identite.')
            meta=unpack(args.archive,args.identite,folder)
            if args.action=='restaurer-local':
                require(input("Confirmer la cible vierge 127.0.0.1:54322 en tapant LOCAL : ")=='LOCAL','Annulé.')
                env=postgres('127.0.0.1',54322,'postgres',getpass.getpass('Mot de passe PostgreSQL LOCAL : '))
                restore(env,LOCAL,getpass.getpass('Clé Storage LOCALE : '),folder,meta)
        print('OK — comptes :',meta['auth'][0], 'fichiers :',len(meta['objects']))


if __name__=='__main__':
    try:
        main()
    except sp.CalledProcessError as e:
        sys.exit('Échec de '+str(e.cmd[0])+' : vérifier version, accès, droits et compatibilité des schémas.')
    except Exception as e:
        sys.exit(str(e) if type(e) is Refus else 'Arrêt sans publication de sauvegarde : '+type(e).__name__)
