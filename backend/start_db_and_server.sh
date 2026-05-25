#!/bin/bash
set -e

echo "=== Miioo 启动脚本 ==="

cd "$(dirname "$0")"

DB_URL=$(grep '^DATABASE_URL=' .env | cut -d '=' -f2-)
PSQL_DB_URL=$(DB_URL="$DB_URL" python3 - <<'PY'
from urllib.parse import urlparse
import os

url = os.environ["DB_URL"].replace("+asyncpg", "")
parsed = urlparse(url)
print(parsed.geturl())
PY
)

PG_DATA_DIR="/opt/homebrew/var/postgresql@16"
PG_PORT="5432"

echo "[1/3] 检查 PostgreSQL 服务..."
if pg_isready -q -p $PG_PORT 2>/dev/null; then
    echo "  ✓ PostgreSQL 已在运行"
else
    echo "  → 启动 PostgreSQL..."
    /opt/homebrew/opt/postgresql@16/bin/pg_ctl -D $PG_DATA_DIR start -l /tmp/postgresql.log
    sleep 2
    if pg_isready -q -p $PG_PORT 2>/dev/null; then
        echo "  ✓ PostgreSQL 启动成功"
    else
        echo "  ✗ PostgreSQL 启动失败，请检查日志: /tmp/postgresql.log"
        exit 1
    fi
fi

echo "[2/3] 验证数据库连接..."
if psql "$PSQL_DB_URL" -c "SELECT 1" > /dev/null 2>&1; then
    echo "  ✓ 数据库连接正常"
else
    echo "  ✗ 数据库连接失败，请检查数据库是否创建"
    exit 1
fi

echo "[3/3] 启动后端服务..."
if [ ! -d ".venv" ]; then
    echo "  → 创建虚拟环境..."
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
fi

source .venv/bin/activate
echo "  → 后端服务启动中 (http://localhost:8000)..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload --reload-exclude '.venv/*'
