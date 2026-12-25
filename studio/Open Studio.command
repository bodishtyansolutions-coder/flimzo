#!/bin/zsh -l
# Double-click on a Mac: starts the studio if it is not running, then opens it.
cd "$(dirname "$0")" || exit 1
address="http://localhost:3100"
if ! curl -fs -o /dev/null "$address/login"; then
  echo "Starting Flimza Studio..."
  nohup npm run dev > .studio.log 2>&1 &
  for _ in {1..90}; do
    curl -fs -o /dev/null "$address/login" && break
    sleep 1
  done
fi
if curl -fs -o /dev/null "$address/login"; then
  open "$address"
else
  echo "The studio did not start. The reason is in this file: $PWD/.studio.log"
fi
