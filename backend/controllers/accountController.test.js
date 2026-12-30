const test = require('node:test');
const assert = require('node:assert/strict');
const passwordResetService = require('../services/passwordResetService');

const originalRequestPasswordReset = passwordResetService.requestPasswordReset;
let requestedEmail = null;
passwordResetService.requestPasswordReset = async email => {
    requestedEmail = email;
    return { status: 'sent' };
};

const { sendPasswordResetLink } = require('./accountController');

test.after(() => {
    passwordResetService.requestPasswordReset = originalRequestPasswordReset;
});

test('account password reset targets the authenticated account email', async () => {
    requestedEmail = null;
    const response = {
        statusCode: null,
        body: null,
        status(statusCode) {
            this.statusCode = statusCode;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };

    await sendPasswordResetLink({
        accountUser: { email: 'owner@example.com' },
        body: { email: 'other@example.com' }
    }, response);

    assert.equal(requestedEmail, 'owner@example.com');
    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
});
