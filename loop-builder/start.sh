#!/bin/bash
# Starts the Loop Builder page: http://127.0.0.1:8765/  (Ctrl+C stops it)
cd "$(dirname "$0")" && exec node tools/serve.js 8765
