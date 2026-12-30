const User = require('../models/User');
const { normalizeUsername } = require('./authService');

const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;

function uniqueUsername(source, userId, usedUsernames) {
    let base = String(source || `user${userId.toString().slice(-8)}`)
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, '_')
        .replace(/^[._-]+|[._-]+$/g, '');
    if (base.length < 3) base = `user_${base}`;
    base = base.slice(0, 30);

    let candidate = base;
    let suffix = 1;
    while (usedUsernames.has(candidate)) {
        suffix += 1;
        const suffixText = `_${suffix}`;
        candidate = `${base.slice(0, 30 - suffixText.length)}${suffixText}`;
    }
    return candidate;
}

async function getIndexes(collection) {
    try {
        return await collection.indexes();
    } catch (error) {
        if (error.code === 26 || error.codeName === 'NamespaceNotFound') return [];
        throw error;
    }
}

async function migrateUsernames() {
    const collection = User.collection;
    let indexes = await getIndexes(collection);

    for (const index of indexes) {
        if (index.unique && index.key.email === 1) {
            await collection.dropIndex(index.name);
        }
    }

    const users = await collection.find({}, {
        projection: { _id: 1, ten_dang_nhap: 1, email: 1 }
    }).toArray();
    const retainedUsernames = new Map();
    const assignedUsernames = new Map();

    for (const user of users) {
        const username = typeof user.ten_dang_nhap === 'string'
            ? normalizeUsername(user.ten_dang_nhap)
            : '';
        if (USERNAME_PATTERN.test(username) && !retainedUsernames.has(username)) {
            retainedUsernames.set(username, user._id);
            assignedUsernames.set(user._id.toString(), username);
        }
    }

    const usedUsernames = new Set(retainedUsernames.keys());
    const operations = [];
    for (const user of users) {
        const key = user._id.toString();
        let username = assignedUsernames.get(key);
        if (!username) {
            const emailPrefix = typeof user.email === 'string' ? user.email.split('@')[0] : '';
            username = uniqueUsername(user.ten_dang_nhap || emailPrefix, user._id, usedUsernames);
            usedUsernames.add(username);
            assignedUsernames.set(key, username);
        }
        if (user.ten_dang_nhap !== username) {
            operations.push({
                updateOne: {
                    filter: { _id: user._id },
                    update: { $set: { ten_dang_nhap: username } }
                }
            });
        }
    }
    if (operations.length) await collection.bulkWrite(operations, { ordered: true });

    indexes = await getIndexes(collection);
    const usernameIndex = indexes.find(index =>
        Object.keys(index.key).length === 1 && index.key.ten_dang_nhap === 1
    );
    if (usernameIndex && !usernameIndex.unique) {
        await collection.dropIndex(usernameIndex.name);
    }
    if (!usernameIndex || !usernameIndex.unique) {
        await collection.createIndex(
            { ten_dang_nhap: 1 },
            { unique: true, name: 'ten_dang_nhap_unique' }
        );
    }

    return { migratedUsers: operations.length };
}

module.exports = { migrateUsernames };
