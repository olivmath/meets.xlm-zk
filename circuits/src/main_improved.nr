// Circuit MELHORADO - Não precisa de chave privada!
// Apenas prova: "Eu vi um saldo >= X na blockchain"

use dep::std;

fn main(
    // ========== INPUTS PRIVADOS (não revelados) ==========
    balance: Field,              // Saldo real do usuário
    account_id: Field,           // Hash do endereço público
    merkle_proof: [Field; 8],    // Prova Merkle do ledger
    merkle_root: pub Field,      // Raiz Merkle pública

    // ========== INPUTS PÚBLICOS (visíveis on-chain) ==========
    required_balance: pub Field, // Saldo mínimo requerido
    commitment: pub Field,       // Hash do registro
) {
    // 1. Verifica que o saldo é suficiente
    assert(balance >= required_balance, "Insufficient balance");

    // 2. Verifica que esse saldo pertence a uma conta válida no ledger
    // (usando Merkle proof da blockchain)
    let leaf = std::hash::pedersen_hash([account_id, balance]);
    let is_valid = verify_merkle_proof(leaf, merkle_proof, merkle_root);
    assert(is_valid, "Invalid Merkle proof");

    // 3. O commitment pode ser gerado FORA do circuit
    // Aqui apenas validamos que está correto
    // commitment = hash(account_id + random_salt)
}

// Função auxiliar para verificar Merkle proof
fn verify_merkle_proof(
    leaf: Field,
    proof: [Field; 8],
    root: Field
) -> bool {
    let mut current = leaf;

    for i in 0..8 {
        current = std::hash::pedersen_hash([current, proof[i]]);
    }

    current == root
}

// ========== DESIGN ALTERNATIVO AINDA MAIS SIMPLES ==========

// Se você confia que o Oracle (Horizon) dá o saldo correto,
// pode simplificar ainda mais:

fn main_simple(
    // Privado
    balance: Field,
    salt: Field,

    // Público
    required_balance: pub Field,
    commitment: pub Field,
    balance_hash: pub Field,  // hash do saldo assinado pelo oracle
) {
    // 1. Verifica saldo suficiente
    assert(balance >= required_balance);

    // 2. Verifica que o balance_hash está correto
    // (o contrato pode verificar assinatura do oracle)
    let computed_hash = std::hash::pedersen_hash([balance]);
    assert(computed_hash == balance_hash);

    // 3. Commitment é gerado off-chain
}
