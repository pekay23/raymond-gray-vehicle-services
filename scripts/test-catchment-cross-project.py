"""Run the VMMS candidate's synthetic tests against this Vehicle Services tree.

Requires an isolated, installed VMMS candidate, PostgreSQL binaries and a
locally bundled VMMS Worker. All databases are disposable and loopback-only.
"""
import os
from pathlib import Path
import socket
import subprocess
import tempfile

vehicle = Path(__file__).resolve().parents[1]
vmms = Path(os.environ["VMMS_PROOF_ROOT"]).resolve()
pg = Path(os.environ["PG_BIN"]).resolve()
worker = Path(os.environ["VMMS_CATCHMENT_WORKER_BUNDLE"]).resolve()
miniflare = Path(os.environ["VMMS_MINIFLARE_PACKAGE"]).resolve()
assert (vmms / "apps/api/test/service-catchment-postgres.test.ts").is_file()
assert worker.is_file() and miniflare.is_file()
base_env = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "NODE_ENV": "test"}

def run(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)

with tempfile.TemporaryDirectory(prefix="rg-catchment-proof-") as tmp:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    data = str(Path(tmp) / "data")
    run([str(pg / "initdb"), "-D", data, "-U", "postgres", "-A", "trust", "--no-locale", "-E", "UTF8"],
        stdout=subprocess.DEVNULL, env=base_env)
    run([str(pg / "pg_ctl"), "-D", data, "-l", tmp + "/server.log", "-o",
         f"-h 127.0.0.1 -p {port} -k {tmp}", "-w", "start"], stdout=subprocess.DEVNULL, env=base_env)
    try:
        setup = """
const {createRequire}=require('node:module');
const {Client}=createRequire(process.env.VMMS_API_PACKAGE)('pg');
(async()=>{const c=new Client({connectionString:process.env.ADMIN});await c.connect();
for(const sql of ['CREATE ROLE vmms_runtime LOGIN','CREATE ROLE vmms_cf_runtime LOGIN NOINHERIT',
'CREATE DATABASE synthetic','CREATE DATABASE raymond_gray_vmms'])await c.query(sql);await c.end();
})().catch(e=>{console.error(e);process.exit(1)});
"""
        run(["node", "-e", setup], env={**base_env, "ADMIN": f"postgresql://postgres@127.0.0.1:{port}/postgres",
            "VMMS_API_PACKAGE": str(vmms / "apps/api/package.json")})
        env = {**base_env,
            "CATCHMENT_TEST_OWNER_URL": f"postgresql://postgres@127.0.0.1:{port}/synthetic",
            "CATCHMENT_TEST_RUNTIME_URL": f"postgresql://vmms_runtime@127.0.0.1:{port}/synthetic",
            "VMMS_PROOF_ROOT": str(vmms), "VMMS_VEHICLE_SERVICES_CANDIDATE": str(vehicle), "VMMS_VS_EXTENDED": "true",
            "VMMS_CATCHMENT_DISPOSABLE": "yes",
            "VMMS_CATCHMENT_PROOF_URL": f"postgresql://postgres@127.0.0.1:{port}/raymond_gray_vmms",
            "VMMS_MINIFLARE_PACKAGE": str(miniflare), "VMMS_CATCHMENT_WORKER_BUNDLE": str(worker),
            "WRANGLER_SEND_METRICS": "false"}
        tsx = str(vmms / "apps/api/node_modules/.bin/tsx")
        run([tsx, "--test", "--test-concurrency=1", "apps/api/test/service-catchment-policy.test.ts",
             "apps/api/test/service-catchment-postgres.test.ts"], cwd=vmms, env=env)
        run(["python3", str(vehicle / "scripts/test-catchment-workerd-gateway.py")], cwd=vmms, env=env)
    finally:
        run([str(pg / "pg_ctl"), "-D", data, "-m", "fast", "-w", "stop"],
            stdout=subprocess.DEVNULL, env=base_env)
