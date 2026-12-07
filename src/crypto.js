'use strict';

/**
 * 加解密工具，对齐《开放平台接口文档汇总》「接口数据加解密场景」：
 *   原参数 -> AES/RSA 加密 -> Base64 encode -> 调用
 *   响应 -> Base64 decode -> AES/RSA 解密 -> 最终结果
 * 认证参数（access_token / access_name / access_pwd / secret_key / corpid）不参与加密。
 */

const crypto = require('node:crypto');
const { E10Error } = require('./errors');

function b64encode(buf) {
  return Buffer.from(buf).toString('base64');
}

function b64decode(str) {
  return Buffer.from(String(str), 'base64');
}

/** 兼容裸 base64 公钥/私钥与带转义换行的 PEM */
function normalizePem(key, type) {
  if (!key) return '';
  let s = String(key).trim().replace(/\\n/g, '\n');
  if (s.includes('-----BEGIN')) return s;
  const label = type === 'private' ? 'PRIVATE KEY' : 'PUBLIC KEY';
  const body = s.replace(/\s+/g, '').match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${body.join('\n')}\n-----END ${label}-----`;
}

function aesAlgorithm(key, mode) {
  const len = Buffer.byteLength(String(key), 'utf8');
  const bits = len >= 32 ? 256 : len >= 24 ? 192 : 128;
  return `aes-${bits}-${mode}`;
}

/**
 * AES 加密（默认 padding：ECB/CBC 为 PKCS5Padding，CFB 为 NoPadding）
 * @param {string} text 明文
 * @param {{key:string, mode?:'ecb'|'cbc'|'cfb', iv?:string}} opts
 * @returns {string} base64 密文
 */
function aesEncrypt(text, opts = {}) {
  if (!opts.key) throw new E10Error('config', 'encrypt_key_missing', 'AES 加密需要配置密钥（16 位字符）');
  const mode = (opts.mode || 'ecb').toLowerCase();
  const alg = aesAlgorithm(opts.key, mode);
  const iv = mode === 'ecb' ? null : Buffer.from(String(opts.iv || opts.key), 'utf8');
  const cipher = crypto.createCipheriv(alg, Buffer.from(String(opts.key), 'utf8'), iv);
  if (mode === 'cfb') cipher.setAutoPadding(false);
  const out = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  return b64encode(out);
}

function aesDecrypt(text, opts = {}) {
  if (!opts.key) throw new E10Error('config', 'encrypt_key_missing', 'AES 解密需要配置密钥');
  const mode = (opts.mode || 'ecb').toLowerCase();
  const alg = aesAlgorithm(opts.key, mode);
  const iv = mode === 'ecb' ? null : Buffer.from(String(opts.iv || opts.key), 'utf8');
  const decipher = crypto.createDecipheriv(alg, Buffer.from(String(opts.key), 'utf8'), iv);
  if (mode === 'cfb') decipher.setAutoPadding(false);
  const out = Buffer.concat([decipher.update(b64decode(text)), decipher.final()]);
  return out.toString('utf8');
}

/** RSA 公钥分段加密（PKCS1 v1.5，单段上限 = 模长/8 - 11） */
function rsaEncrypt(text, publicKey) {
  const pem = normalizePem(publicKey, 'public');
  if (!pem) throw new E10Error('config', 'encrypt_key_missing', 'RSA 加密需要配置公钥');
  const keyObj = crypto.createPublicKey(pem);
  const modulusBytes = Math.ceil((keyObj.asymmetricKeyDetails?.modulusLength || 2048) / 8);
  const maxChunk = modulusBytes - 11;
  const data = Buffer.from(String(text), 'utf8');
  const chunks = [];
  for (let i = 0; i < data.length; i += maxChunk) {
    chunks.push(crypto.publicEncrypt({ key: pem, padding: crypto.constants.RSA_PKCS1_PADDING }, data.subarray(i, i + maxChunk)));
  }
  return b64encode(Buffer.concat(chunks));
}

/** RSA 私钥分段解密 */
function rsaDecrypt(text, privateKey) {
  const pem = normalizePem(privateKey, 'private');
  if (!pem) throw new E10Error('config', 'encrypt_key_missing', 'RSA 解密需要配置私钥');
  const keyObj = crypto.createPrivateKey(pem);
  const modulusBytes = Math.ceil((keyObj.asymmetricKeyDetails?.modulusLength || 2048) / 8);
  const data = b64decode(text);
  const chunks = [];
  for (let i = 0; i < data.length; i += modulusBytes) {
    chunks.push(
      crypto.privateDecrypt({ key: pem, padding: crypto.constants.RSA_PKCS1_PADDING }, data.subarray(i, i + modulusBytes)),
    );
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** 按 profile.encrypt 配置加密单个参数值 */
function encryptValue(value, enc) {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  if (!enc || !enc.type || enc.type === 'none') return value;
  if (enc.type === 'aes') return aesEncrypt(text, { key: enc.key, mode: enc.mode, iv: enc.iv });
  if (enc.type === 'rsa') return rsaEncrypt(text, enc.publicKey);
  return value;
}

function decryptValue(value, enc) {
  if (!enc || !enc.type || enc.type === 'none') return value;
  if (enc.type === 'aes') return aesDecrypt(value, { key: enc.key, mode: enc.mode, iv: enc.iv });
  if (enc.type === 'rsa') return rsaDecrypt(value, enc.privateKey);
  return value;
}

function md5(text) {
  return crypto.createHash('md5').update(String(text), 'utf8').digest('hex');
}

function sha1(text) {
  return crypto.createHash('sha1').update(String(text), 'utf8').digest('hex');
}

function randomToken(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

module.exports = {
  b64encode,
  b64decode,
  normalizePem,
  aesEncrypt,
  aesDecrypt,
  rsaEncrypt,
  rsaDecrypt,
  encryptValue,
  decryptValue,
  md5,
  sha1,
  randomToken,
};
