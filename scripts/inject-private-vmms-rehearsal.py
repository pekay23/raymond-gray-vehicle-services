"""Add Vehicle assertions to an explicitly disposable VMMS export only."""
import json
from pathlib import Path
import sys
import tempfile

root = Path(sys.argv[1]).resolve()
vehicle = Path(__file__).resolve().parents[1]
if root.parent != Path(tempfile.gettempdir()).resolve() or not root.name.startswith("rg-vmms-private-rehearsal."):
    raise SystemExit("Expected a disposable rehearsal export under the system temporary directory")
target = root / "scripts/catchment-stage-postgres-fixture.ts"
source = target.read_text()
anchor = " await changeSyntheticCatchmentFixture(owner,'retire');"
if source.count(anchor) != 1 or "Exercise the actual Vehicle adapter" in source:
    raise SystemExit("Unexpected fixture or already injected")
fragment = (vehicle / "tests/fixtures/private-vmms-rehearsal.fragment.txt").read_text()
target.write_text(source.replace(anchor, fragment.replace("__VEHICLE_ROOT__", json.dumps(str(vehicle))) + "\n" + anchor))
