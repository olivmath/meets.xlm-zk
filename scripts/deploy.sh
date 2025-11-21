#!/bin/bash

# Script automatizado de deploy

set -e

# Cores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_success() { echo -e "${GREEN}✅ $1${NC}"; }
print_error() { echo -e "${RED}❌ $1${NC}"; }
print_info() { echo -e "${BLUE}ℹ️  $1${NC}"; }
print_warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }

echo "🚀 Deploy do Contrato Meets XLM-ZK"
echo ""

# Verifica argumentos
NETWORK=${1:-futurenet}
IDENTITY=${2:-deployer}

print_info "Network: $NETWORK"
print_info "Identity: $IDENTITY"
echo ""

# Verifica se identity existe
if ! soroban keys show "$IDENTITY" &> /dev/null; then
    print_error "Identity '$IDENTITY' não encontrada"
    echo ""
    echo "Crie uma identity com:"
    echo "  soroban keys generate $IDENTITY"
    exit 1
fi

# Obtém endereço
DEPLOYER_ADDRESS=$(soroban keys address "$IDENTITY")
print_success "Deployer address: $DEPLOYER_ADDRESS"

# Verifica saldo
print_info "Verificando saldo..."
BALANCE=$(soroban keys balance "$IDENTITY" --network "$NETWORK" 2>/dev/null || echo "0")

if [ "$BALANCE" == "0" ] || [ -z "$BALANCE" ]; then
    print_warning "Saldo baixo ou zerado"
    echo ""
    echo "Obtenha fundos do Friendbot:"

    if [ "$NETWORK" == "futurenet" ]; then
        FRIENDBOT_URL="https://friendbot-futurenet.stellar.org/?addr=$DEPLOYER_ADDRESS"
        echo "  curl \"$FRIENDBOT_URL\""
    elif [ "$NETWORK" == "testnet" ]; then
        FRIENDBOT_URL="https://friendbot.stellar.org/?addr=$DEPLOYER_ADDRESS"
        echo "  curl \"$FRIENDBOT_URL\""
    fi

    exit 1
else
    print_success "Saldo: $BALANCE XLM"
fi

echo ""
print_info "Compilando contrato..."

# Compila contrato
cd contracts/event_registry
cargo build --target wasm32-unknown-unknown --release --quiet

# Otimiza
print_info "Otimizando WASM..."
soroban contract optimize \
    --wasm target/wasm32-unknown-unknown/release/event_registry.wasm

WASM_PATH=$(find target -name "*.optimized.wasm" | head -n 1)

if [ -z "$WASM_PATH" ]; then
    print_error "WASM otimizado não encontrado"
    exit 1
fi

print_success "WASM: $WASM_PATH"
cd ../..

echo ""
print_info "Fazendo deploy..."

# Deploy
CONTRACT_ID=$(soroban contract deploy \
    --wasm "contracts/event_registry/$WASM_PATH" \
    --source "$IDENTITY" \
    --network "$NETWORK" \
    2>&1)

if [ $? -eq 0 ]; then
    print_success "Deploy realizado!"
    echo ""
    echo "📝 Contract ID:"
    echo "   $CONTRACT_ID"
    echo ""

    # Salva contract ID
    echo "$CONTRACT_ID" > .contract_id
    print_success "Contract ID salvo em .contract_id"

    echo ""
    print_info "Para inicializar o contrato:"
    echo ""
    echo "  soroban contract invoke \\"
    echo "    --id $CONTRACT_ID \\"
    echo "    --source $IDENTITY \\"
    echo "    --network $NETWORK \\"
    echo "    -- \\"
    echo "    initialize \\"
    echo "    --organizer $DEPLOYER_ADDRESS \\"
    echo "    --required_balance 10000000000 \\"  # 1000 XLM
    echo "    --max_participants 100"
    echo ""

else
    print_error "Erro no deploy: $CONTRACT_ID"
    exit 1
fi
