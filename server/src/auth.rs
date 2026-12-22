//! The wire encoding and password stretching match @serenity-kit/opaque 1.1.
//! Do not replace the existing records when migrating from schema v2.
use anyhow::{Result, anyhow, ensure};
use argon2::{Algorithm, Argon2, Params, Version};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD as B64};
use opaque_ke::{
    CipherSuite, ClientRegistration, ClientRegistrationFinishParameters, CredentialFinalization,
    CredentialRequest, Ristretto255, ServerLogin, ServerLoginParameters, ServerRegistration,
    ServerSetup, TripleDh,
};
use rand::{RngCore, rngs::OsRng};
use sha2::{Digest, Sha256, Sha512};

pub struct Suite;
impl CipherSuite for Suite {
    type OprfCs = Ristretto255;
    type KeyExchange = TripleDh<Ristretto255, Sha512>;
    type Ksf = Argon2<'static>;
}

pub type Setup = ServerSetup<Suite>;
pub type Challenge = ServerLogin<Suite>;

pub fn token() -> String {
    let mut bytes = [0; 32];
    OsRng.fill_bytes(&mut bytes);
    bytes.iter().map(|v| format!("{v:02x}")).collect()
}

pub fn new_password() -> String {
    let mut bytes = [0; 18];
    OsRng.fill_bytes(&mut bytes);
    B64.encode(bytes)
}

pub fn identifier(account: &str) -> String {
    format!(
        "{:x}",
        Sha256::digest(format!("fmm:login:{}", account.to_ascii_lowercase()))
    )
}

pub fn fresh_setup() -> String {
    B64.encode(Setup::new(&mut OsRng).serialize())
}

pub fn read_setup(serialized: &str) -> Result<Setup> {
    Setup::deserialize(&B64.decode(serialized)?).map_err(|_| anyhow!("无效的 OPAQUE 存档"))
}

// This function is only called by the local provisioning CLI.
pub fn register(setup: &Setup, user: &str, password: &str) -> Result<String> {
    ensure!(
        (15..=128).contains(&password.chars().count()) && !password.chars().any(char::is_control),
        "密码需为 15–128 个字符且不含控制符"
    );
    let password = password.as_bytes();
    let registration = ClientRegistration::<Suite>::start(&mut OsRng, password)
        .map_err(|_| anyhow!("不能生成注册请求"))?;
    let response = ServerRegistration::start(setup, registration.message, user.as_bytes())
        .map_err(|_| anyhow!("不能生成注册响应"))?;
    let params = Params::new(19456, 2, 1, None).map_err(|_| anyhow!("Argon2 参数错误"))?;
    let ksf = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let record = registration
        .state
        .finish(
            &mut OsRng,
            password,
            response.message,
            ClientRegistrationFinishParameters::new(Default::default(), Some(&ksf)),
        )
        .map_err(|_| anyhow!("不能生成密码记录"))?;
    Ok(B64.encode(record.message.serialize()))
}

pub fn valid_record(value: &str) -> bool {
    B64.decode(value)
        .is_ok_and(|b| ServerRegistration::<Suite>::deserialize(&b).is_ok())
}

pub fn begin(
    setup: &Setup,
    user: &str,
    record: Option<&str>,
    request: &str,
) -> Option<(Challenge, String)> {
    let req = CredentialRequest::deserialize(&B64.decode(request).ok()?).ok()?;
    let secret = match record {
        Some(r) => Some(ServerRegistration::deserialize(&B64.decode(r).ok()?).ok()?),
        None => None, // The library supplies a dummy record for unknown/disabled users.
    };
    let result = ServerLogin::start(
        &mut OsRng,
        setup,
        secret,
        req,
        user.as_bytes(),
        ServerLoginParameters::default(),
    )
    .ok()?;
    Some((result.state, B64.encode(result.message.serialize())))
}

pub fn finish(state: Challenge, proof: &str) -> bool {
    let Ok(input) = B64.decode(proof) else {
        return false;
    };
    let Ok(message) = CredentialFinalization::deserialize(&input) else {
        return false;
    };
    state
        .finish(message, ServerLoginParameters::default())
        .is_ok()
}
