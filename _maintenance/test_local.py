"""Deux clusters PostgreSQL jetables. API Storage simulée, aucune clé existante."""
import contextlib
import io
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess as sp
import tempfile
from unittest.mock import patch
import coffre as c


@contextlib.contextmanager
def cluster(path):
    path.mkdir()
    password=secrets.token_hex(20)
    (path/'pass').write_text(password+'\n')
    data=path/'data'
    sp.run(['initdb','-D',data,'-U','postgres','-A','scram-sha-256','--pwfile',path/'pass',
            '-E','UTF8','--locale=C'],check=True,stdout=sp.DEVNULL)
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
    ctl=['pg_ctl','-D',data,'-w']
    sp.run(ctl+['-l',path/'log','-o',f'-k {path} -h 127.0.0.1 -p {port}','start'],check=True)
    try:
        env=c.postgres('127.0.0.1',port,'postgres',password)
        c.query(env,"""
        CREATE ROLE authenticated;
        CREATE SCHEMA auth;
        CREATE SCHEMA storage;
        CREATE TABLE auth.users(id int PRIMARY KEY, encrypted_password text);
        CREATE TABLE auth.identities(id int PRIMARY KEY,user_id int REFERENCES auth.users);
        CREATE TABLE auth.mfa_factors(id int PRIMARY KEY,user_id int REFERENCES auth.users);
        CREATE TABLE storage.buckets(id text PRIMARY KEY,name text,public boolean);
        CREATE TABLE storage.objects(bucket_id text,name text,version text,metadata jsonb,owner_id text,user_metadata jsonb);
        ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
        CREATE PUBLICATION supabase_realtime;
        """)
        yield env
    finally:
        sp.run(ctl+['-m','immediate','stop'],check=True)


def test(root,src,dst):
    c.query(src,"""
    CREATE SCHEMA dc_test;
    CREATE TABLE dc_test.traces(n int);
    CREATE TABLE public.heros(id serial PRIMARY KEY, compte int REFERENCES auth.users, nom text);
    CREATE FUNCTION dc_test.log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
    AS $$ BEGIN INSERT INTO dc_test.traces VALUES(NEW.id); RETURN NEW; END $$;
    CREATE TRIGGER journal AFTER INSERT ON public.heros FOR EACH ROW EXECUTE FUNCTION dc_test.log();
    CREATE TRIGGER inscription AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION dc_test.log();
    ALTER TABLE public.heros ENABLE ROW LEVEL SECURITY;
    CREATE POLICY prive ON public.heros FOR SELECT TO authenticated USING(compte=1);
    GRANT SELECT ON public.heros TO authenticated;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.heros;
    CREATE POLICY portrait ON storage.objects FOR SELECT TO authenticated USING(false);
    INSERT INTO auth.users VALUES(1,'fictif'),(2,'fictif');
    INSERT INTO auth.identities VALUES(3,1);
    INSERT INTO auth.mfa_factors VALUES(4,2);
    INSERT INTO public.heros(compte,nom) VALUES(1,'Hélène'),(2,'Autre');
    INSERT INTO storage.buckets VALUES('portraits','portraits',false);
    INSERT INTO storage.objects VALUES('portraits','a/b été.webp','1','{"size":4}',NULL,NULL);
    """)
    src.update(PGOPTIONS='-c default_transaction_read_only=on',PGHOST='localhost')
    files={}
    def api(url,key,path,data=None,*args):
        if path=='bucket':
            if data:
                assert not json.loads(data)['public']
                c.query(dst,"INSERT INTO storage.buckets VALUES('portraits','portraits',false)")
            return io.BytesIO(b'[]')
        assert path.endswith('portraits/a/b%20%C3%A9t%C3%A9.webp')
        if data:
            files['test']=data
            c.query(dst,"INSERT INTO storage.objects VALUES('portraits','a/b été.webp','2',NULL,NULL,NULL)")
        return io.BytesIO(b'JEU!' if url=='fixture' else files['test'])

    key=root/'cle'
    sp.run(['age-keygen','-o',key],check=True,stderr=sp.DEVNULL)
    pub=sp.check_output(['age-keygen','-y',key]).decode().strip()
    out,restored=root/'sortie',root/'copie'
    out.mkdir()
    restored.mkdir()
    archive=root/'test.age'
    with patch.object(c,'storage',api):
        c.export(src,'fixture','',out)
        c.pack(out,pub,archive)
        meta=c.unpack(archive,key,restored)
        c.restore(dst,c.LOCAL,'',restored,meta)
        for env in [dst,src]:
            try:
                c.restore(env,c.LOCAL,'',restored,meta)
            except ValueError:
                continue
            raise AssertionError('Cible interdite acceptée')
    assert files['test']==b'JEU!'
    assert c.query(dst,'SET ROLE authenticated; SELECT nom FROM heros')=='Hélène'
    assert c.query(dst,"SELECT count(*) FROM pg_policies WHERE policyname='portrait'")=='1'
    assert c.query(dst,'SELECT count(*) FROM auth.identities JOIN auth.users ON user_id=users.id')=='1'
    assert c.query(dst,"SELECT count(*) FROM pg_publication_tables WHERE tablename='heros'")=='1'
    assert c.query(dst,"INSERT INTO auth.users VALUES(3,'test'); INSERT INTO heros(compte,nom) VALUES(3,'Test') RETURNING id")=='3'
    assert c.query(dst,'SELECT count(*) FROM dc_test.traces')=='6'
    damaged=root/'abime.age'
    damaged.write_bytes(archive.read_bytes()[:-32])
    (root/'rejet').mkdir()
    try:
        c.unpack(damaged,key,root/'rejet')
    except Exception:
        print('Archive tronquée refusée')
    else:
        raise AssertionError('Archive incomplète acceptée')
    print('OK — comptes, RLS, droits, relations, séquence, triggers, publication et fichier')


if __name__=='__main__':
    os.umask(0o077)
    with tempfile.TemporaryDirectory() as work:
        root=Path(work)
        with cluster(root/'a') as source,cluster(root/'b') as target:
            test(root,source,target)
