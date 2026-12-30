const test = require('node:test');
const assert = require('node:assert/strict');
const {
    buildLocalSearchQueries,
    isFormerTraVinhResult,
    isFormerTraVinhNominatimResult
} = require('./geocodingService');

test('local geocoder searches addresses with both former and current province names', () => {
    assert.deepEqual(buildLocalSearchQueries('12 Nguyễn Du'), [
        '12 Nguyễn Du, Trà Vinh, Việt Nam',
        '12 Nguyễn Du, Việt Nam',
        '12 Nguyễn Du, Vĩnh Long, Việt Nam'
    ]);
    assert.deepEqual(buildLocalSearchQueries('12 Nguyễn Du, Vĩnh Long'), [
        '12 Nguyễn Du, Vĩnh Long, Việt Nam'
    ]);
});

test('geocoding accepts former Tra Vinh districts and rejects locations outside the region', () => {
    assert.equal(isFormerTraVinhResult({
        properties: { county: 'Cầu Kè', state: 'Vĩnh Long' },
        geometry: { coordinates: [106.3, 10.2] }
    }), true);
    assert.equal(isFormerTraVinhResult({
        properties: { state: 'Vĩnh Long' },
        geometry: { coordinates: [105.6, 10.4] }
    }), false);
    assert.equal(isFormerTraVinhResult({
        properties: { state: 'Vĩnh Long' },
        geometry: { coordinates: [106.3, 9.9] }
    }), true);
    assert.equal(isFormerTraVinhResult({
        properties: { state: 'Vĩnh Long' },
        geometry: { coordinates: [106.3, 10.2] }
    }), true);
});

test('Nominatim search results are checked using their district and coordinates', () => {
    assert.equal(isFormerTraVinhNominatimResult({
        lat: '10.2',
        lon: '106.3',
        address: { county: 'Cầu Kè', state: 'Vĩnh Long' }
    }), true);
    assert.equal(isFormerTraVinhNominatimResult({
        lat: '10.4',
        lon: '105.6',
        address: { city: 'Vĩnh Long' }
    }), false);
});
