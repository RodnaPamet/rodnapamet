#!/bin/sh
# Fetches what ClamAV knows about harmful files, and then looks for news every two hours. If the first
# attempt fails, the scanner ends, because one that knows nothing calls everything harmless.
set -eu
freshclam --foreground --stdout
freshclam --daemon --foreground --stdout --checks=12 &
exec clamd
