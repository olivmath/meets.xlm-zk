.PHONY: all build-circuit build-contract build-client test-circuit test-contract deploy-contract clean help

# Variáveis
CIRCUIT_DIR = circuits
CONTRACT_DIR = contracts/event_registry
CLIENT_DIR = client
TARGET_DIR = target

# Network (pode ser testnet, futurenet, ou mainnet)
NETWORK ?= futurenet

# Help
help:
	@echo "🚀 Meets XLM-ZK - Build System"
	@echo ""
	@echo "Comandos disponíveis:"
	@echo "  make all              - Compila tudo (circuit, contract, client)"
	@echo "  make build-circuit    - Compila o circuit Noir"
	@echo "  make build-contract   - Compila o contrato Soroban"
	@echo "  make build-client     - Compila o cliente TypeScript"
	@echo "  make test-circuit     - Testa o circuit Noir"
	@echo "  make test-contract    - Testa o contrato Soroban"
	@echo "  make deploy-contract  - Faz deploy do contrato (requer DEPLOYER_SECRET)"
	@echo "  make clean            - Limpa arquivos de build"
	@echo ""
	@echo "Variáveis de ambiente:"
	@echo "  NETWORK=futurenet     - Network para deploy (testnet, futurenet, mainnet)"
	@echo "  DEPLOYER_SECRET=...   - Secret key para deploy"
	@echo ""

# Compila tudo
all: build-circuit build-contract build-client
	@echo "✅ Build completo!"

# Compila o circuit Noir
build-circuit:
	@echo "🧮 Compilando circuit Noir..."
	cd $(CIRCUIT_DIR) && nargo compile
	cd $(CIRCUIT_DIR) && nargo codegen-verifier
	@echo "✅ Circuit compilado!"

# Testa o circuit Noir
test-circuit:
	@echo "🧪 Testando circuit Noir..."
	cd $(CIRCUIT_DIR) && nargo test
	@echo "✅ Testes do circuit passaram!"

# Compila o contrato Soroban
build-contract:
	@echo "📦 Compilando contrato Soroban..."
	cd $(CONTRACT_DIR) && cargo build --target wasm32-unknown-unknown --release
	@echo "🔧 Otimizando WASM..."
	cd $(CONTRACT_DIR) && soroban contract optimize \
		--wasm target/wasm32-unknown-unknown/release/event_registry.wasm
	@echo "✅ Contrato compilado!"

# Testa o contrato Soroban
test-contract:
	@echo "🧪 Testando contrato Soroban..."
	cd $(CONTRACT_DIR) && cargo test
	@echo "✅ Testes do contrato passaram!"

# Compila o cliente TypeScript
build-client:
	@echo "📚 Instalando dependências do cliente..."
	cd $(CLIENT_DIR) && npm install
	@echo "🔨 Compilando cliente TypeScript..."
	cd $(CLIENT_DIR) && npm run build
	@echo "✅ Cliente compilado!"

# Deploy do contrato
deploy-contract: build-contract
	@echo "🚀 Fazendo deploy do contrato na $(NETWORK)..."
ifndef DEPLOYER_SECRET
	@echo "❌ Erro: Defina DEPLOYER_SECRET=... com sua secret key"
	@exit 1
endif
	@WASM_PATH=$$(find $(CONTRACT_DIR)/target -name "*.optimized.wasm" | head -n 1); \
	if [ -z "$$WASM_PATH" ]; then \
		echo "❌ Erro: WASM otimizado não encontrado"; \
		exit 1; \
	fi; \
	echo "📄 Usando WASM: $$WASM_PATH"; \
	CONTRACT_ID=$$(soroban contract deploy \
		--wasm $$WASM_PATH \
		--source $(DEPLOYER_SECRET) \
		--network $(NETWORK) 2>&1); \
	if [ $$? -eq 0 ]; then \
		echo "✅ Contrato deployed!"; \
		echo "📝 Contract ID: $$CONTRACT_ID"; \
		echo "$$CONTRACT_ID" > .contract_id; \
		echo ""; \
		echo "Para inicializar o contrato:"; \
		echo "  make init-contract CONTRACT_ID=$$CONTRACT_ID"; \
	else \
		echo "❌ Erro no deploy: $$CONTRACT_ID"; \
		exit 1; \
	fi

# Inicializa o contrato (após deploy)
init-contract:
	@echo "🎬 Inicializando contrato..."
ifndef DEPLOYER_SECRET
	@echo "❌ Erro: Defina DEPLOYER_SECRET=... com sua secret key"
	@exit 1
endif
ifndef CONTRACT_ID
	@echo "❌ Erro: Defina CONTRACT_ID=... com o ID do contrato"
	@exit 1
endif
ifndef REQUIRED_BALANCE
	$(eval REQUIRED_BALANCE := 10000000000)
endif
ifndef MAX_PARTICIPANTS
	$(eval MAX_PARTICIPANTS := 100)
endif
	@soroban contract invoke \
		--id $(CONTRACT_ID) \
		--source $(DEPLOYER_SECRET) \
		--network $(NETWORK) \
		-- \
		initialize \
		--organizer $(shell soroban keys address deployer) \
		--required_balance $(REQUIRED_BALANCE) \
		--max_participants $(MAX_PARTICIPANTS)
	@echo "✅ Contrato inicializado!"

# Limpa arquivos de build
clean:
	@echo "🧹 Limpando arquivos de build..."
	cd $(CIRCUIT_DIR) && rm -rf target/
	cd $(CONTRACT_DIR) && cargo clean
	cd $(CLIENT_DIR) && rm -rf dist/ node_modules/
	rm -f .contract_id
	@echo "✅ Limpeza concluída!"

# Instala dependências necessárias
install-deps:
	@echo "📦 Instalando dependências do sistema..."
	@echo "Verificando Rust..."
	@command -v rustc >/dev/null 2>&1 || { echo "❌ Rust não encontrado. Instale: https://rustup.rs/"; exit 1; }
	@echo "✅ Rust OK"
	@echo "Verificando Noir..."
	@command -v nargo >/dev/null 2>&1 || { echo "❌ Noir não encontrado. Instale: https://noir-lang.org/docs/getting_started/installation"; exit 1; }
	@echo "✅ Noir OK"
	@echo "Verificando Soroban CLI..."
	@command -v soroban >/dev/null 2>&1 || { echo "❌ Soroban CLI não encontrado. Instale: https://soroban.stellar.org/docs/getting-started/setup"; exit 1; }
	@echo "✅ Soroban CLI OK"
	@echo "Verificando Node.js..."
	@command -v node >/dev/null 2>&1 || { echo "❌ Node.js não encontrado. Instale: https://nodejs.org/"; exit 1; }
	@echo "✅ Node.js OK"
	@echo ""
	@echo "✅ Todas as dependências estão instaladas!"
