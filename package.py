"""Build reproducible distribution of original workflow, no runtime dependencies."""
import hashlib
from pathlib import Path
import re
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
ROOT=Path(__file__).resolve().parent
FILES=sorted([
 ".github/workflows/ci.yml",".gitignore","LICENSE","README.md","TEST-EVIDENCE.md",
 "build-workflow.mjs","intakeflow.workflow.json","run-contract.mjs",
 "smoke-n8n.mjs","package.py","tests/contract.test.mjs",
 "nodes/02-validate.js","nodes/03-dedup.js","nodes/04-route.js",
 "nodes/05-retry.js","nodes/06-audit.js","fixtures/events.json",
 "fixtures/expectations.json","fixtures/report.json",
]+(["fixtures/native-n8n-result.json"] if (ROOT/"fixtures/native-n8n-result.json").exists() else []))
out=ROOT/"dist"/"IntakeFlow-n8n-v1.0.0.zip"
out.parent.mkdir(exist_ok=True)
manifest="".join(f"{hashlib.sha256((ROOT/name).read_bytes()).hexdigest()}  {name}\n" for name in FILES)
# narrow secret key / token signature scan, not a comprehensive classifier
patterns=[rb"-----BEGIN [A-Z ]*PRIVATE KEY-----",rb"gh[pousr]_[A-Za-z0-9_]{20,}",rb"AKIA[A-Z0-9]{16}",rb"sk-[A-Za-z0-9]{30,}"]
for name in FILES:
 data=(ROOT/name).read_bytes()
 if name!="package.py" and any(re.search(p,data) for p in patterns):
  raise ValueError("potential credential signature in "+name)
with ZipFile(out,"w") as z:
 for name,data in [(n,(ROOT/n).read_bytes()) for n in FILES]+[("SHA256SUMS",manifest.encode())]:
  info=ZipInfo("IntakeFlow-n8n-v1.0.0/"+name,(2027,1,1,0,0,0))
  info.create_system=3;info.external_attr=0o100644<<16;info.compress_type=ZIP_DEFLATED
  z.writestr(info,data,compresslevel=9)
print(out.name,out.stat().st_size,hashlib.sha256(out.read_bytes()).hexdigest(),len(FILES),"allowlisted files")
