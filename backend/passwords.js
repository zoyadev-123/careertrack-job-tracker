const {
    randomBytes,
    scrypt,
    timingSafeEqual
} = require('node:crypto');

const { promisify } = require('node:util');

const scryptAsync = promisify(scrypt);

const options = {
    N: 32768,
    r: 8,
    p: 3,
    maxmem: 64 * 1024 * 1024
};

async function hashPassword(password) {
    const salt = randomBytes(16);

    const hash = await scryptAsync(
        password, salt, 64, options
    );

    return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
    if (typeof storedHash !== 'string') {
        return false;
    }

    const [algorithm, saltHex, hashHex] = storedHash.split('$');

    if (
        algorithm !== 'scrypt' ||
        !/^[a-f0-9]{32}$/.test(saltHex || '') ||
        !/^[a-f0-9]{128}$/.test(hashHex || '')
    ) {
        return false;
    }

    const salt = Buffer.from(saltHex, 'hex');
    const stored = Buffer.from(hashHex, 'hex');

    const supplied = await scryptAsync(
        password, salt, 64, options
    );

    return timingSafeEqual(stored, supplied);
}

module.exports = {
    hashPassword,
    verifyPassword
};