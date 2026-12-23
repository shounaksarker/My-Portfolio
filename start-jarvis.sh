#!/bin/bash
# Lets Jarvis answer with AI on this machine.
# The key is typed here, stays in memory, and is never saved or printed.
cd "$(dirname "$0")" || exit 1
printf 'TokenHarbor key (it stays hidden while you paste): '
read -rs TOKENHARBOR_API_KEY; echo
[ -n "$TOKENHARBOR_API_KEY" ] || { echo "No key given."; exit 1; }
export TOKENHARBOR_API_KEY
exec node jarvis-local.js
