#!/bin/bash
set -e

echo "==> Installing dependencies..."
pnpm install

echo "==> Pushing database schema..."
pnpm --filter @workspace/db run push-force

echo "==> Setup complete!"
