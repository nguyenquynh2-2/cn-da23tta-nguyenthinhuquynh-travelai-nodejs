(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.TravelRecommendation = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const defaultWeights = Object.freeze({ similarity: 0.65, rating: 0.25, distance: 0.1 });

    function normalizeText(value) {
        return String(value || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/đ/g, 'd')
            .replace(/Đ/g, 'd')
            .toLowerCase();
    }

    function characterNgrams(value, minLength = 3, maxLength = 4) {
        const text = normalizeText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
        const grams = [];
        for (const token of text.split(/\s+/).filter(Boolean)) {
            const padded = ` ${token} `;
            for (let size = minLength; size <= maxLength; size += 1) {
                for (let index = 0; index <= padded.length - size; index += 1) {
                    grams.push(padded.slice(index, index + size));
                }
            }
        }
        return grams;
    }

    function categoryFeatures(place) {
        const types = Array.isArray(place && place.Loai) ? place.Loai : [];
        return types.map(type => `type:${normalizeText(type).trim()}`).filter(Boolean);
    }

    function vectorizePlace(place, idf) {
        const vector = new Map();
        categoryFeatures(place).forEach(feature => vector.set(feature, 1));
        return vector;
    }

    function buildDestinationVectors(places) {
        const vectors = places.map((place, index) => ({
            place,
            vector: vectorizePlace(place, new Map()),
            index
        }));
        vectors.idf = new Map();
        return vectors;
    }

    function averageVectors(vectors) {
        const result = new Map();
        if (!vectors.length) return result;
        vectors.forEach(vector => vector.forEach((value, key) =>
            result.set(key, (result.get(key) || 0) + value / vectors.length)));
        return result;
    }

    function buildUserVector(interests, history, destinationVectors) {
        const profileVectors = [];
        const interestVector = new Map();
        (Array.isArray(interests) ? interests : []).forEach(type =>
            interestVector.set(`type:${normalizeText(type).trim()}`, 1));
        if (interestVector.size) profileVectors.push(interestVector);

        const historicalPlaces = Array.isArray(history) ? history : [];
        historicalPlaces.forEach(place => {
            const matched = destinationVectors.find(item => item.place._id && item.place._id === place._id)
                || { vector: vectorizePlace(place, destinationVectors.idf || new Map()) };
            profileVectors.push(matched.vector);
        });
        return averageVectors(profileVectors);
    }

    function cosineSimilarity(first, second) {
        let dot = 0;
        let firstNorm = 0;
        let secondNorm = 0;
        first.forEach((value, key) => {
            firstNorm += value * value;
            dot += value * (second.get(key) || 0);
        });
        second.forEach(value => { secondNorm += value * value; });
        if (!firstNorm || !secondNorm) return 0;
        return dot / (Math.sqrt(firstNorm) * Math.sqrt(secondNorm));
    }

    function normalizeCategories(values) {
        return values
            .flatMap(value => String(value || '').split(/[\/|]/))
            .map(value => normalizeText(value).trim())
            .filter(Boolean);
    }

    function selectCandidateEntries(places, interests) {
        const selectedCategories = new Set(normalizeCategories(
            Array.isArray(interests) ? interests : []
        ));
        return places.map((place, index) => ({ place, index }))
            .filter(({ place }) => {
                if (!selectedCategories.size) return true;
                const placeCategories = normalizeCategories([
                    ...(Array.isArray(place && place.Loai) ? place.Loai : []),
                    place && place.LoaiChinh
                ]);
                return placeCategories.some(category => selectedCategories.has(category));
            });
    }

    function filterCandidatesByInterests(places, interests) {
        if (!Array.isArray(places)) return [];
        return selectCandidateEntries(places, interests).map(({ place }) => place);
    }

    function scoreCandidates(places, interests, history = [], roadDistancesKm = [], weights = {}) {
        const weightKeys = Object.keys(defaultWeights);
        if (Object.keys(weights).some(key => !weightKeys.includes(key))) {
            throw new TypeError('Có thành phần trọng số gợi ý không được hỗ trợ.');
        }
        const selectedWeights = {
            ...defaultWeights,
            ...weights
        };
        const weightTotal = Object.values(selectedWeights).reduce((total, weight) => {
            if (!Number.isFinite(weight) || weight < 0) {
                throw new RangeError('Trọng số gợi ý phải là số không âm.');
            }
            return total + weight;
        }, 0);
        if (weightTotal <= 0) throw new RangeError('Tổng trọng số gợi ý phải lớn hơn 0.');
        Object.keys(selectedWeights).forEach(key => { selectedWeights[key] /= weightTotal; });

        const candidates = selectCandidateEntries(places, interests);
        const candidatePlaces = candidates.map(({ place }) => place);
        const vectors = buildDestinationVectors(candidatePlaces);
        const profile = buildUserVector(interests, history, vectors);
        const hasProfile = profile.size > 0;
        const ratings = candidatePlaces
            .map(place => Number(place && place.DiemDanhGia))
            .filter(rating => Number.isFinite(rating) && rating > 0);
        const maxRating = Math.max(5, ...ratings);
        return vectors.map(item => {
            const originalIndex = candidates[item.index].index;
            const similarityScore = hasProfile ? cosineSimilarity(profile, item.vector) : 0.5;
            return {
                ...item,
                index: originalIndex,
                similarityScore,
                preferenceScore: selectedWeights.similarity * similarityScore
                    + selectedWeights.rating * (
                        Number.isFinite(Number(item.place.DiemDanhGia))
                        && Number(item.place.DiemDanhGia) > 0
                            ? Math.min(1, Number(item.place.DiemDanhGia) / maxRating)
                            : 0
                    )
                    + selectedWeights.distance
                        / (1 + Math.max(0, Number(roadDistancesKm[originalIndex]) || 0) / 25)
            };
        });
    }

    return {
        normalizeText,
        characterNgrams,
        buildDestinationVectors,
        vectorizePlace,
        buildUserVector,
        cosineSimilarity,
        filterCandidatesByInterests,
        scoreCandidates,
        defaultWeights
    };
}));
