const geocodingCache = new Map();
const reverseGeocodingCache = new Map();
let lastRequestAt = 0;
const formerTraVinhDistricts = [
    'tra vinh', 'duyen hai', 'cau ngang', 'cang long',
    'cau ke', 'chau thanh', 'tieu can', 'tra cu'
];
const locationsOutsideFormerTraVinh = ['ben tre', 'ba tri'];

function normalizeLocationText(value) {
    return String(value || '').normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .toLocaleLowerCase('vi');
}

function isFormerTraVinhResult(feature) {
    const properties = feature?.properties || {};
    const administrativeText = normalizeLocationText([
        properties.suburb,
        properties.district,
        properties.county,
        properties.city,
        properties.town,
        properties.village,
        properties.state
    ].filter(Boolean).join(' '));
    const [longitude, latitude] = feature.geometry?.coordinates || [];
    return isFormerTraVinhLocation(latitude, longitude, administrativeText);
}

function isFormerTraVinhLocation(latitude, longitude, locationText) {
    const administrativeText = normalizeLocationText(locationText);
    if (locationsOutsideFormerTraVinh.some(name => administrativeText.includes(name))) return false;
    if (formerTraVinhDistricts.some(name => administrativeText.includes(name))) return true;

    return Number.isFinite(latitude) && Number.isFinite(longitude)
        && latitude >= 9.3 && latitude <= 10.35
        && longitude >= 105.5 && longitude <= 106.75;
}

function buildLocalSearchQueries(query) {
    const normalizedQuery = String(query || '').trim().replace(/\s+/g, ' ');
    const normalizedText = normalizeLocationText(normalizedQuery);
    const queries = [];
    if (!normalizedText.includes('tra vinh') && !normalizedText.includes('vinh long')) {
        queries.push(`${normalizedQuery}, Trà Vinh, Việt Nam`);
    }
    queries.push(`${normalizedQuery}, Việt Nam`);
    if (!normalizedText.includes('vinh long')) {
        queries.push(`${normalizedQuery}, Vĩnh Long, Việt Nam`);
    }
    return Array.from(new Set(queries));
}

async function requestPhotonFeatures(query, useLocalBias = false) {
    const waitTime = Math.max(0, 1000 - (Date.now() - lastRequestAt));
    if (waitTime) await new Promise(resolve => setTimeout(resolve, waitTime));
    lastRequestAt = Date.now();

    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('limit', '5');
    url.searchParams.set('q', query);
    if (useLocalBias) {
        url.searchParams.set('lat', '9.9348');
        url.searchParams.set('lon', '106.3451');
    }

    let response;
    try {
        response = await fetch(url, {
            headers: {
                'Accept-Language': 'vi',
                'User-Agent': 'TraVinhTravelAI/1.0'
            },
            signal: AbortSignal.timeout(8000)
        });
    } catch (cause) {
        const error = new Error('Backend không kết nối được Photon. Hãy kiểm tra Internet hoặc tường lửa trên máy chạy backend.');
        error.statusCode = 502;
        error.cause = cause;
        throw error;
    }
    if (!response.ok) {
        const error = new Error(`Photon trả về HTTP ${response.status}. Hãy thử lại sau.`);
        error.statusCode = 502;
        throw error;
    }

    const results = await response.json();
    return Array.isArray(results?.features) ? results.features : [];
}

async function requestNominatimFeatures(query) {
    const waitTime = Math.max(0, 1000 - (Date.now() - lastRequestAt));
    if (waitTime) await new Promise(resolve => setTimeout(resolve, waitTime));
    lastRequestAt = Date.now();

    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', query);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '10');
    url.searchParams.set('countrycodes', 'vn');
    url.searchParams.set('viewbox', '105.5,10.35,106.75,9.3');
    url.searchParams.set('accept-language', 'vi');

    let response;
    try {
        response = await fetch(url, {
            headers: {
                'Accept-Language': 'vi',
                'User-Agent': 'TraVinhTravelAI/1.0'
            },
            signal: AbortSignal.timeout(8000)
        });
    } catch (cause) {
        const error = new Error('Backend không kết nối được Nominatim để tìm địa chỉ OSM.');
        error.statusCode = 502;
        error.cause = cause;
        throw error;
    }
    if (!response.ok) {
        const error = new Error(`Nominatim trả về HTTP ${response.status}.`);
        error.statusCode = 502;
        throw error;
    }
    const results = await response.json();
    return Array.isArray(results) ? results : [];
}

function isFormerTraVinhNominatimResult(result) {
    const address = result.address || {};
    const addressText = [
        address.suburb,
        address.city_district,
        address.district,
        address.county,
        address.city,
        address.town,
        address.village,
        address.state
    ].filter(Boolean).join(' ');
    return isFormerTraVinhLocation(Number(result.lat), Number(result.lon), addressText);
}

function getNominatimDisplayName(result) {
    const address = result.address || {};
    const namedPlace = result.name || address.amenity || address.shop
        || address.tourism || address.leisure || address.building;
    return [
        namedPlace,
        [address.house_number, address.road].filter(Boolean).join(' '),
        address.neighbourhood || address.quarter || address.suburb,
        address.city_district || address.district || address.county,
        address.city || address.town || address.village,
        address.state,
        address.country
    ].filter(Boolean).filter((part, index, parts) => parts.indexOf(part) === index).join(', ')
        || result.display_name;
}

async function findLocation(query) {
    const normalizedQuery = query.trim().replace(/\s+/g, ' ').toLocaleLowerCase('vi');
    if (normalizedQuery.length < 3) {
        const error = new Error('Vui lòng nhập địa chỉ xuất phát có ít nhất 3 ký tự.');
        error.statusCode = 400;
        throw error;
    }

    if (geocodingCache.has(normalizedQuery)) return geocodingCache.get(normalizedQuery);

    const localQueries = buildLocalSearchQueries(query);
    let selectedFeature = null;
    let photonError = null;
    for (const localQuery of localQueries) {
        try {
            const features = await requestPhotonFeatures(localQuery, true);
            selectedFeature = features.find(isFormerTraVinhResult) || null;
            if (selectedFeature) break;
        } catch (error) {
            photonError = error;
            break;
        }
    }

    let nominatimResult = null;
    let nominatimError = null;
    if (!selectedFeature) {
        for (const localQuery of localQueries) {
            try {
                const results = await requestNominatimFeatures(localQuery);
                nominatimResult = results.find(isFormerTraVinhNominatimResult) || null;
                if (nominatimResult) break;
            } catch (error) {
                nominatimError = error;
                break;
            }
        }
    }
    if (!selectedFeature && !nominatimResult) {
        if (nominatimError) throw nominatimError;
        if (photonError && localQueries.length === 1) throw photonError;
        return null;
    }

    const isNominatim = Boolean(nominatimResult);
    const [longitude, latitude] = isNominatim
        ? [Number(nominatimResult.lon), Number(nominatimResult.lat)]
        : selectedFeature.geometry?.coordinates || [];
    const properties = selectedFeature?.properties || {};
    const displayName = isNominatim
        ? getNominatimDisplayName(nominatimResult)
        : [
            properties.name,
            [properties.housenumber, properties.street].filter(Boolean).join(' '),
            properties.suburb,
            properties.county || properties.district,
            properties.city || properties.town || properties.village,
            properties.state,
            properties.country
        ].filter(Boolean).filter((part, index, parts) => parts.indexOf(part) === index).join(', ');
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)
        || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
        throw new Error('Dịch vụ định vị trả về tọa độ không hợp lệ.');
    }

    const location = {
        Lat: latitude,
        Lng: longitude,
        displayName: displayName || query.trim(),
        estimated: false
    };
    geocodingCache.set(normalizedQuery, location);
    return location;
}

async function findNearbyAddress(latitude, longitude) {
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90
        || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
        const error = new Error('Tọa độ GPS không hợp lệ.');
        error.statusCode = 400;
        throw error;
    }

    const cacheKey = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
    if (reverseGeocodingCache.has(cacheKey)) return reverseGeocodingCache.get(cacheKey);

    const waitTime = Math.max(0, 1000 - (Date.now() - lastRequestAt));
    if (waitTime) await new Promise(resolve => setTimeout(resolve, waitTime));
    lastRequestAt = Date.now();

    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.searchParams.set('lat', String(latitude));
    url.searchParams.set('lon', String(longitude));
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('namedetails', '1');
    url.searchParams.set('extratags', '1');
    url.searchParams.set('zoom', '18');
    url.searchParams.set('accept-language', 'vi');

    let response;
    try {
        response = await fetch(url, {
            headers: {
                'Accept-Language': 'vi',
                'User-Agent': 'TraVinhTravelAI/1.0'
            },
            signal: AbortSignal.timeout(8000)
        });
    } catch (cause) {
        const error = new Error('Backend không kết nối được dịch vụ tra cứu khu vực GPS.');
        error.statusCode = 502;
        error.cause = cause;
        throw error;
    }
    if (!response.ok) {
        const error = new Error(`Dịch vụ tra cứu khu vực trả về HTTP ${response.status}.`);
        error.statusCode = 502;
        throw error;
    }

    const result = await response.json();
    const address = result.address || {};
    const namedPlace = result.name
        || result.namedetails?.name
        || address.university
        || address.college
        || address.school
        || address.dormitory
        || address.market
        || address.marketplace
        || address.library
        || address.shop
        || address.amenity
        || address.building
        || address.leisure
        || address.tourism;
    const street = [address.house_number, address.road].filter(Boolean).join(' ');
    const displayName = [
        namedPlace,
        street,
        address.neighbourhood || address.quarter || address.suburb,
        address.city_district || address.district || address.county,
        address.city || address.town || address.village,
        address.state,
        address.country
    ].filter(Boolean).filter((part, index, parts) => parts.indexOf(part) === index).join(', ')
        || result.display_name;

    if (!displayName) return null;
    const location = { Lat: latitude, Lng: longitude, displayName };
    reverseGeocodingCache.set(cacheKey, location);
    return location;
}

module.exports = {
    findLocation,
    findNearbyAddress,
    buildLocalSearchQueries,
    isFormerTraVinhResult,
    isFormerTraVinhNominatimResult
};
