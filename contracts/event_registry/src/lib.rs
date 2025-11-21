#![no_std]

use soroban_sdk::{
    contract, contractimpl, contracttype, contracterror,
    Address, BytesN, Env, Map, Symbol, Vec, vec
};

/// Estrutura para armazenar dados do participante registrado
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RegisteredUser {
    pub commitment: BytesN<32>,
    pub nullifier: BytesN<32>,
    pub nft_reserved: bool,
    pub nft_claimed: bool,
    pub registration_timestamp: u64,
}

/// Configuração do evento
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct EventConfig {
    pub required_xlm_balance: i128,
    pub max_participants: u32,
    pub event_start_time: u64,
    pub organizer: Address,
}

/// Metadata do NFT mintado
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NFTMetadata {
    pub token_id: u64,
    pub rarity: u8,
    pub mint_timestamp: u64,
    pub owner: Address,
}

/// Chaves para armazenamento persistente
#[contracttype]
#[derive(Clone)]
pub enum DataKey {
    EventConfig,
    Participant(BytesN<32>),  // Key: commitment
    UsedNullifier(BytesN<32>), // Key: nullifier
    NFTCounter,
    NFTMetadata(u64), // Key: token_id
    ParticipantCount,
}

/// Erros do contrato
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    NotInitialized = 1,
    AlreadyInitialized = 2,
    InvalidProof = 3,
    DuplicateRegistration = 4,
    EventFull = 5,
    NotRegistered = 6,
    AlreadyClaimed = 7,
    InvalidSignature = 8,
    Unauthorized = 9,
    InvalidBalance = 10,
}

#[contract]
pub struct EventRegistry;

#[contractimpl]
impl EventRegistry {

    /// Inicializa o contrato de evento
    ///
    /// # Argumentos
    /// * `organizer` - Endereço do organizador do evento
    /// * `required_balance` - Saldo mínimo de XLM necessário (em stroops)
    /// * `max_participants` - Número máximo de participantes
    pub fn initialize(
        env: Env,
        organizer: Address,
        required_balance: i128,
        max_participants: u32,
    ) -> Result<(), Error> {

        // Verifica se já foi inicializado
        if env.storage().instance().has(&DataKey::EventConfig) {
            return Err(Error::AlreadyInitialized);
        }

        organizer.require_auth();

        let config = EventConfig {
            required_xlm_balance: required_balance,
            max_participants,
            event_start_time: env.ledger().timestamp(),
            organizer: organizer.clone(),
        };

        env.storage().instance().set(&DataKey::EventConfig, &config);
        env.storage().instance().set(&DataKey::NFTCounter, &0u64);
        env.storage().instance().set(&DataKey::ParticipantCount, &0u32);

        env.events().publish(
            (Symbol::new(&env, "initialized"),),
            (organizer, required_balance, max_participants)
        );

        Ok(())
    }

    /// Registra um participante com prova ZK
    ///
    /// # Argumentos
    /// * `commitment` - Hash do endereço público + salt
    /// * `nullifier` - Hash único para prevenir dupla inscrição
    /// * `proof` - Prova ZK serializada
    /// * `balance_sufficient` - Resultado público da prova
    pub fn register_participant(
        env: Env,
        commitment: BytesN<32>,
        nullifier: BytesN<32>,
        proof: BytesN<256>,
        balance_sufficient: bool,
    ) -> Result<(), Error> {

        // 1. Verifica se o contrato foi inicializado
        let config: EventConfig = env.storage()
            .instance()
            .get(&DataKey::EventConfig)
            .ok_or(Error::NotInitialized)?;

        // 2. Verifica a prova ZK
        if !Self::verify_zk_proof(&env, &commitment, &nullifier, &proof, balance_sufficient) {
            return Err(Error::InvalidProof);
        }

        // 3. Verifica se nullifier já foi usado (previne dupla inscrição)
        if env.storage().persistent().has(&DataKey::UsedNullifier(nullifier.clone())) {
            return Err(Error::DuplicateRegistration);
        }

        // 4. Verifica se commitment já foi registrado
        if env.storage().persistent().has(&DataKey::Participant(commitment.clone())) {
            return Err(Error::DuplicateRegistration);
        }

        // 5. Verifica capacidade do evento
        let participant_count: u32 = env.storage()
            .instance()
            .get(&DataKey::ParticipantCount)
            .unwrap_or(0);

        if participant_count >= config.max_participants {
            return Err(Error::EventFull);
        }

        // 6. Registra o participante
        let user = RegisteredUser {
            commitment: commitment.clone(),
            nullifier: nullifier.clone(),
            nft_reserved: true,
            nft_claimed: false,
            registration_timestamp: env.ledger().timestamp(),
        };

        env.storage().persistent().set(&DataKey::Participant(commitment.clone()), &user);
        env.storage().persistent().set(&DataKey::UsedNullifier(nullifier.clone()), &true);
        env.storage().instance().set(&DataKey::ParticipantCount, &(participant_count + 1));

        // 7. Emite evento
        env.events().publish(
            (Symbol::new(&env, "registered"),),
            (commitment, nullifier)
        );

        Ok(())
    }

    /// Check-in e mint de NFT
    ///
    /// # Argumentos
    /// * `commitment` - Commitment usado no registro
    /// * `recipient` - Endereço que receberá o NFT
    pub fn checkin_and_mint(
        env: Env,
        commitment: BytesN<32>,
        recipient: Address,
    ) -> Result<u64, Error> {

        // Requer autorização do recipiente
        recipient.require_auth();

        // 1. Verifica que participante está registrado
        let mut user: RegisteredUser = env.storage()
            .persistent()
            .get(&DataKey::Participant(commitment.clone()))
            .ok_or(Error::NotRegistered)?;

        // 2. Verifica que NFT não foi claimed
        if user.nft_claimed {
            return Err(Error::AlreadyClaimed);
        }

        // 3. Gera raridade usando randomness on-chain
        let rarity = Self::generate_rarity(&env);

        // 4. Incrementa contador de NFTs
        let mut token_id: u64 = env.storage()
            .instance()
            .get(&DataKey::NFTCounter)
            .unwrap_or(0);
        token_id += 1;

        // 5. Cria metadata do NFT
        let nft_metadata = NFTMetadata {
            token_id,
            rarity,
            mint_timestamp: env.ledger().timestamp(),
            owner: recipient.clone(),
        };

        // 6. Armazena metadata
        env.storage().persistent().set(&DataKey::NFTMetadata(token_id), &nft_metadata);

        // 7. Atualiza estado do usuário
        user.nft_claimed = true;
        env.storage().persistent().set(&DataKey::Participant(commitment.clone()), &user);

        // 8. Atualiza contador
        env.storage().instance().set(&DataKey::NFTCounter, &token_id);

        // 9. Emite evento
        env.events().publish(
            (Symbol::new(&env, "nft_minted"),),
            (token_id, recipient, rarity)
        );

        Ok(token_id)
    }

    /// Obtém configuração do evento
    pub fn get_config(env: Env) -> Result<EventConfig, Error> {
        env.storage()
            .instance()
            .get(&DataKey::EventConfig)
            .ok_or(Error::NotInitialized)
    }

    /// Obtém dados de um participante
    pub fn get_participant(env: Env, commitment: BytesN<32>) -> Result<RegisteredUser, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Participant(commitment))
            .ok_or(Error::NotRegistered)
    }

    /// Obtém metadata de um NFT
    pub fn get_nft(env: Env, token_id: u64) -> Option<NFTMetadata> {
        env.storage()
            .persistent()
            .get(&DataKey::NFTMetadata(token_id))
    }

    /// Obtém número de participantes registrados
    pub fn get_participant_count(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&DataKey::ParticipantCount)
            .unwrap_or(0)
    }

    /// Verifica se um nullifier já foi usado
    pub fn is_nullifier_used(env: Env, nullifier: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::UsedNullifier(nullifier))
    }

    // ========== Funções Internas ==========

    /// Verifica prova ZK (simplificado - em produção, use verificador Noir)
    fn verify_zk_proof(
        env: &Env,
        commitment: &BytesN<32>,
        nullifier: &BytesN<32>,
        proof: &BytesN<256>,
        balance_sufficient: bool,
    ) -> bool {
        // TODO: Integrar verificador Noir compilado para Soroban
        // Por enquanto, implementação simplificada

        // Verifica que não são valores vazios
        if commitment.len() == 0 || nullifier.len() == 0 || proof.len() == 0 {
            return false;
        }

        // Verifica que o balance é suficiente
        if !balance_sufficient {
            return false;
        }

        // Em produção, aqui você chamaria:
        // noir_verifier::verify(commitment, nullifier, proof)

        true
    }

    /// Gera raridade usando randomness on-chain
    /// Distribuição:
    /// - 50% Comum (1)
    /// - 30% Incomum (2)
    /// - 15% Raro (3)
    /// - 4% Épico (4)
    /// - 1% Lendário (5)
    fn generate_rarity(env: &Env) -> u8 {
        // Usa prng do Soroban baseado no ledger
        let random_bytes = env.prng().gen::<[u8; 32]>();
        let random_value = u32::from_le_bytes([
            random_bytes[0],
            random_bytes[1],
            random_bytes[2],
            random_bytes[3],
        ]);

        let roll = random_value % 100;

        match roll {
            0..=49 => 1,   // Comum - 50%
            50..=79 => 2,  // Incomum - 30%
            80..=94 => 3,  // Raro - 15%
            95..=98 => 4,  // Épico - 4%
            99 => 5,       // Lendário - 1%
            _ => 1,
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use soroban_sdk::{testutils::{Address as _, Ledger}, Address, BytesN, Env};

    #[test]
    fn test_initialize() {
        let env = Env::default();
        let contract_id = env.register_contract(None, EventRegistry);
        let client = EventRegistryClient::new(&env, &contract_id);

        let organizer = Address::generate(&env);
        let required_balance: i128 = 1000_0000000; // 1000 XLM
        let max_participants: u32 = 100;

        env.mock_all_auths();

        let result = client.initialize(&organizer, &required_balance, &max_participants);
        assert!(result.is_ok());

        let config = client.get_config().unwrap();
        assert_eq!(config.required_xlm_balance, required_balance);
        assert_eq!(config.max_participants, max_participants);
        assert_eq!(config.organizer, organizer);
    }

    #[test]
    fn test_register_participant() {
        let env = Env::default();
        let contract_id = env.register_contract(None, EventRegistry);
        let client = EventRegistryClient::new(&env, &contract_id);

        let organizer = Address::generate(&env);

        env.mock_all_auths();

        client.initialize(&organizer, &1000_0000000, &100).unwrap();

        let commitment = BytesN::from_array(&env, &[1u8; 32]);
        let nullifier = BytesN::from_array(&env, &[2u8; 32]);
        let proof = BytesN::from_array(&env, &[0u8; 256]);

        let result = client.register_participant(&commitment, &nullifier, &proof, &true);
        assert!(result.is_ok());

        let count = client.get_participant_count();
        assert_eq!(count, 1);

        let user = client.get_participant(&commitment).unwrap();
        assert_eq!(user.commitment, commitment);
        assert_eq!(user.nft_reserved, true);
        assert_eq!(user.nft_claimed, false);
    }

    #[test]
    fn test_prevent_duplicate_registration() {
        let env = Env::default();
        let contract_id = env.register_contract(None, EventRegistry);
        let client = EventRegistryClient::new(&env, &contract_id);

        let organizer = Address::generate(&env);

        env.mock_all_auths();

        client.initialize(&organizer, &1000_0000000, &100).unwrap();

        let commitment = BytesN::from_array(&env, &[1u8; 32]);
        let nullifier = BytesN::from_array(&env, &[2u8; 32]);
        let proof = BytesN::from_array(&env, &[0u8; 256]);

        client.register_participant(&commitment, &nullifier, &proof, &true).unwrap();

        // Tenta registrar novamente com mesmo nullifier
        let result = client.register_participant(&commitment, &nullifier, &proof, &true);
        assert_eq!(result, Err(Ok(Error::DuplicateRegistration)));
    }

    #[test]
    fn test_checkin_and_mint() {
        let env = Env::default();
        env.ledger().set_timestamp(12345);

        let contract_id = env.register_contract(None, EventRegistry);
        let client = EventRegistryClient::new(&env, &contract_id);

        let organizer = Address::generate(&env);
        let recipient = Address::generate(&env);

        env.mock_all_auths();

        client.initialize(&organizer, &1000_0000000, &100).unwrap();

        let commitment = BytesN::from_array(&env, &[1u8; 32]);
        let nullifier = BytesN::from_array(&env, &[2u8; 32]);
        let proof = BytesN::from_array(&env, &[0u8; 256]);

        client.register_participant(&commitment, &nullifier, &proof, &true).unwrap();

        let token_id = client.checkin_and_mint(&commitment, &recipient).unwrap();
        assert_eq!(token_id, 1);

        let nft = client.get_nft(&token_id).unwrap();
        assert_eq!(nft.token_id, 1);
        assert_eq!(nft.owner, recipient);
        assert!(nft.rarity >= 1 && nft.rarity <= 5);

        let user = client.get_participant(&commitment).unwrap();
        assert_eq!(user.nft_claimed, true);
    }

    #[test]
    fn test_prevent_double_claim() {
        let env = Env::default();
        let contract_id = env.register_contract(None, EventRegistry);
        let client = EventRegistryClient::new(&env, &contract_id);

        let organizer = Address::generate(&env);
        let recipient = Address::generate(&env);

        env.mock_all_auths();

        client.initialize(&organizer, &1000_0000000, &100).unwrap();

        let commitment = BytesN::from_array(&env, &[1u8; 32]);
        let nullifier = BytesN::from_array(&env, &[2u8; 32]);
        let proof = BytesN::from_array(&env, &[0u8; 256]);

        client.register_participant(&commitment, &nullifier, &proof, &true).unwrap();
        client.checkin_and_mint(&commitment, &recipient).unwrap();

        // Tenta claim novamente
        let result = client.checkin_and_mint(&commitment, &recipient);
        assert_eq!(result, Err(Ok(Error::AlreadyClaimed)));
    }

    #[test]
    fn test_rarity_distribution() {
        let env = Env::default();

        // Testa que a função de raridade retorna valores válidos
        for _ in 0..100 {
            let rarity = EventRegistry::generate_rarity(&env);
            assert!(rarity >= 1 && rarity <= 5);
        }
    }
}
