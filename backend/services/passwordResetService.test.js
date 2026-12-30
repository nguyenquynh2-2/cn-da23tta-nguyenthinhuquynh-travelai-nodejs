const test = require('node:test');
const assert = require('node:assert/strict');
const User = require('../models/User');
const { hashPassword, verifyPassword } = require('../utils/password');
const emailService = require('./emailService');
const {
    PASSWORD_RESET_TOKEN_TTL_MS,
    hashPasswordResetToken,
    requestPasswordReset,
    resetPassword
} = require('./passwordResetService');

test('password reset requests store a token hash and send the raw token only by email', async t => {
    const originalFindOne = User.findOne;
    const originalSendEmail = emailService.sendPasswordResetEmail;
    t.after(() => {
        User.findOne = originalFindOne;
        emailService.sendPasswordResetEmail = originalSendEmail;
    });

    const user = {
        email: 'traveler@example.com',
        trang_thai_tai_khoan: true,
        save: async () => {}
    };
    let emailPayload;
    User.findOne = async criteria => {
        assert.deepEqual(criteria, { email: 'traveler@example.com' });
        return user;
    };
    emailService.sendPasswordResetEmail = async payload => {
        emailPayload = payload;
    };

    const startedAt = Date.now();
    assert.deepEqual(await requestPasswordReset(' TRAVELER@example.com '), { status: 'sent' });

    assert.match(emailPayload.token, /^[a-f0-9]{64}$/);
    assert.equal(emailPayload.to, user.email);
    assert.equal(user.password_reset_token_hash, hashPasswordResetToken(emailPayload.token));
    assert.notEqual(user.password_reset_token_hash, emailPayload.token);
    assert.ok(user.password_reset_expires_at.getTime() >= startedAt + PASSWORD_RESET_TOKEN_TTL_MS);
    assert.ok(user.password_reset_expires_at.getTime() <= Date.now() + PASSWORD_RESET_TOKEN_TTL_MS);
});

test('password reset accepts an unexpired token once and invalidates existing sessions', async t => {
    const originalFindOne = User.findOne;
    const originalUpdateOne = User.updateOne;
    t.after(() => {
        User.findOne = originalFindOne;
        User.updateOne = originalUpdateOne;
    });

    const token = 'a'.repeat(64);
    const tokenHash = hashPasswordResetToken(token);
    const user = {
        _id: 'user-id',
        mat_khau: await hashPassword('old-password'),
        password_reset_token_hash: tokenHash,
        password_reset_expires_at: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
        session_token_hash: 'existing-session-hash',
        session_expires_at: new Date(Date.now() + PASSWORD_RESET_TOKEN_TTL_MS),
        save: async () => {}
    };
    User.findOne = criteria => ({
        select: async () => {
            assert.equal(criteria.password_reset_token_hash, tokenHash);
            assert.ok(criteria.password_reset_expires_at.$gt instanceof Date);
            return user.password_reset_token_hash === tokenHash ? { _id: user._id } : null;
        }
    });
    User.updateOne = async (criteria, update) => {
        assert.equal(criteria._id, user._id);
        assert.equal(criteria.password_reset_token_hash, tokenHash);
        assert.ok(criteria.password_reset_expires_at.$gt instanceof Date);
        if (user.password_reset_token_hash !== tokenHash) return { modifiedCount: 0 };
        Object.assign(user, update.$set);
        return { modifiedCount: 1 };
    };

    assert.deepEqual(await resetPassword(token, 'new-password-123'), { status: 'reset', userId: 'user-id' });
    assert.equal(await verifyPassword('new-password-123', user.mat_khau), true);
    assert.equal(await verifyPassword('old-password', user.mat_khau), false);
    assert.equal(user.password_reset_token_hash, null);
    assert.equal(user.password_reset_expires_at, null);
    assert.equal(user.session_token_hash, null);
    assert.equal(user.session_expires_at, null);
    assert.deepEqual(await resetPassword(token, 'another-password'), { status: 'invalid-token' });
});

test('password reset rejects malformed tokens without querying users', async t => {
    const originalFindOne = User.findOne;
    t.after(() => {
        User.findOne = originalFindOne;
    });
    User.findOne = () => {
        assert.fail('User lookup should not run for malformed tokens.');
    };

    assert.deepEqual(await resetPassword('not-a-token', 'new-password-123'), { status: 'invalid-token' });
});

test('password reset only queries tokens that have not expired', async t => {
    const originalFindOne = User.findOne;
    t.after(() => {
        User.findOne = originalFindOne;
    });
    User.findOne = criteria => ({
        select: async () => {
            assert.ok(criteria.password_reset_expires_at.$gt instanceof Date);
            assert.ok(criteria.password_reset_expires_at.$gt.getTime() <= Date.now());
            return null;
        }
    });

    assert.deepEqual(await resetPassword('b'.repeat(64), 'new-password-123'), { status: 'invalid-token' });
});
