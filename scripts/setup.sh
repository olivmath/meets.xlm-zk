#!/bin/bash

# Script de setup inicial do projeto

set -e

echo "🚀 Setup do projeto Meets XLM-ZK"
echo ""

# Cores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Função para printar com cor
print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_info() {
    echo -e "${YELLOW}ℹ️  $1${NC}"
}

# Verifica dependências
echo "📦 Verificando dependências..."
echo ""

# Rust
if command -v rustc &> /dev/null; then
    print_success "Rust $(rustc --version)"
else
    print_error "Rust não encontrado"
    echo "   Instale em: https://rustup.rs/"
    exit 1
fi

# Cargo
if command -v cargo &> /dev/null; then
    print_success "Cargo $(cargo --version)"
else
    print_error "Cargo não encontrado"
    exit 1
fi

# Wasm32 target
if rustup target list | grep -q "wasm32-unknown-unknown (installed)"; then
    print_success "wasm32-unknown-unknown target instalado"
else
    print_info "Instalando wasm32-unknown-unknown target..."
    rustup target add wasm32-unknown-unknown
    print_success "wasm32-unknown-unknown target instalado"
fi

# Soroban CLI
if command -v soroban &> /dev/null; then
    print_success "Soroban CLI $(soroban --version)"
else
    print_error "Soroban CLI não encontrado"
    echo "   Instale em: https://soroban.stellar.org/docs/getting-started/setup"
    exit 1
fi

# Nargo (Noir)
if command -v nargo &> /dev/null; then
    print_success "Nargo $(nargo --version)"
else
    print_error "Nargo não encontrado"
    echo "   Instale em: https://noir-lang.org/docs/getting_started/installation"
    exit 1
fi

# Node.js
if command -v node &> /dev/null; then
    print_success "Node.js $(node --version)"
else
    print_error "Node.js não encontrado"
    echo "   Instale em: https://nodejs.org/"
    exit 1
fi

# npm
if command -v npm &> /dev/null; then
    print_success "npm $(npm --version)"
else
    print_error "npm não encontrado"
    exit 1
fi

echo ""
echo "🔧 Instalando dependências do projeto..."
echo ""

# Instala dependências do cliente
print_info "Instalando dependências do cliente TypeScript..."
cd client && npm install
cd ..
print_success "Dependências do cliente instaladas"

echo ""
echo "🔨 Compilando projeto..."
echo ""

# Compila circuit Noir
print_info "Compilando circuit Noir..."
cd circuits
nargo compile
nargo codegen-verifier
cd ..
print_success "Circuit Noir compilado"

# Compila contrato Soroban
print_info "Compilando contrato Soroban..."
cd contracts/event_registry
cargo build --target wasm32-unknown-unknown --release
cd ../..
print_success "Contrato Soroban compilado"

# Compila cliente TypeScript
print_info "Compilando cliente TypeScript..."
cd client
npm run build
cd ..
print_success "Cliente TypeScript compilado"

echo ""
echo "✅ Setup concluído com sucesso!"
echo ""
echo "📚 Próximos passos:"
echo ""
echo "1. Configure sua network Stellar:"
echo "   soroban network add futurenet --rpc-url https://rpc-futurenet.stellar.org --network-passphrase 'Test SDF Future Network ; October 2022'"
echo ""
echo "2. Crie uma identity para deploy:"
echo "   soroban keys generate deployer"
echo "   soroban keys address deployer"
echo ""
echo "3. Obtenha fundos no Friendbot (para testnet/futurenet):"
echo "   curl \"https://friendbot-futurenet.stellar.org/?addr=\$(soroban keys address deployer)\""
echo ""
echo "4. Faça deploy do contrato:"
echo "   make deploy-contract DEPLOYER_SECRET=\$(soroban keys show deployer) NETWORK=futurenet"
echo ""
echo "5. Inicialize o contrato:"
echo "   make init-contract CONTRACT_ID=<contract_id> DEPLOYER_SECRET=\$(soroban keys show deployer)"
echo ""
