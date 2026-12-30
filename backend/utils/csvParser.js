function parseCsvRecords(content) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;

    for (let index = 0; index < content.length; index += 1) {
        const character = content[index];
        if (quoted) {
            if (character === '"' && content[index + 1] === '"') {
                field += '"';
                index += 1;
            } else if (character === '"') {
                quoted = false;
            } else {
                field += character;
            }
        } else if (character === '"') {
            quoted = true;
        } else if (character === ',') {
            row.push(field);
            field = '';
        } else if (character === '\n' || character === '\r') {
            if (character === '\r' && content[index + 1] === '\n') index += 1;
            row.push(field);
            if (row.some(value => value.trim())) rows.push(row);
            row = [];
            field = '';
        } else {
            field += character;
        }
    }

    if (quoted) throw new Error('Dữ liệu CSV có dấu ngoặc kép chưa đóng.');
    if (field || row.length) {
        row.push(field);
        if (row.some(value => value.trim())) rows.push(row);
    }
    if (!rows.length) throw new Error('Tệp CSV không có dữ liệu.');

    const headers = rows.shift().map(header => header.trim().replace(/^\uFEFF/, ''));
    if (headers.some(header => !header)) throw new Error('Tệp CSV có tên cột trống.');
    return rows.map(values => Object.fromEntries(
        headers.map((header, index) => [header, (values[index] || '').trim()])
    ));
}

function parseCoordinate(value, integerDigits) {
    const normalized = String(value).trim();
    const digits = normalized.replace(/\D/g, '');
    let decimalIndex = integerDigits;
    if (integerDigits === 1) {
        const leadingDegrees = Number(digits.slice(0, 2));
        if (leadingDegrees >= 10 && leadingDegrees <= 90) decimalIndex = 2;
    }
    if (digits.length <= decimalIndex) return NaN;

    const coordinate = Number(`${digits.slice(0, decimalIndex)}.${digits.slice(decimalIndex)}`);
    return normalized.startsWith('-') ? -coordinate : coordinate;
}

function parseMoney(value) {
    const digits = String(value).replace(/\D/g, '');
    return digits ? Number(digits) : 0;
}

function parsePriceAverage(value) {
    const amounts = (String(value).match(/\d[\d.,]*/g) || [])
        .map(amount => Number(amount.replace(/\D/g, '')))
        .filter(Number.isFinite);
    if (!amounts.length) return NaN;
    return Math.round(amounts.reduce((sum, amount) => sum + amount, 0) / amounts.length);
}

function parseRating(value) {
    const match = String(value).match(/\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(',', '.')) : null;
}

module.exports = { parseCsvRecords, parseCoordinate, parseMoney, parsePriceAverage, parseRating };
