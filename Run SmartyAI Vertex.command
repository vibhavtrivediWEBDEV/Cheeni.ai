#!/bin/bash
bash "$(cd "$(dirname "$0")" && pwd)/scripts/vertex-local-dmg.sh"
echo; echo "Ho gaya. Ye window khuli rehne do (backend chal raha hai)."
read -r -p "Enter dabao to close..." _
