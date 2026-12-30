(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.TravelRoadCore = api;
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    function pushHeap(heap, node, distance) {
        if (heap.size === heap.nodes.length) {
            const capacity = heap.nodes.length * 2;
            const nodes = new Int32Array(capacity);
            const distances = new Float64Array(capacity);
            nodes.set(heap.nodes);
            distances.set(heap.distances);
            heap.nodes = nodes;
            heap.distances = distances;
        }

        let index = heap.size;
        heap.size += 1;
        while (index > 0) {
            const parentIndex = Math.floor((index - 1) / 2);
            if (heap.distances[parentIndex] <= distance) break;
            heap.nodes[index] = heap.nodes[parentIndex];
            heap.distances[index] = heap.distances[parentIndex];
            index = parentIndex;
        }
        heap.nodes[index] = node;
        heap.distances[index] = distance;
    }

    function popHeap(heap) {
        const node = heap.nodes[0];
        const distance = heap.distances[0];
        heap.size -= 1;
        if (heap.size) {
            const lastNode = heap.nodes[heap.size];
            const lastDistance = heap.distances[heap.size];
            let index = 0;
            while (true) {
                const leftIndex = index * 2 + 1;
                const rightIndex = leftIndex + 1;
                if (leftIndex >= heap.size) break;
                const smallerIndex = rightIndex < heap.size
                    && heap.distances[rightIndex] < heap.distances[leftIndex]
                    ? rightIndex
                    : leftIndex;
                if (heap.distances[smallerIndex] >= lastDistance) break;
                heap.nodes[index] = heap.nodes[smallerIndex];
                heap.distances[index] = heap.distances[smallerIndex];
                index = smallerIndex;
            }
            heap.nodes[index] = lastNode;
            heap.distances[index] = lastDistance;
        }
        return { node, distance };
    }

    function runDijkstra(nodeCount, offsets, targets, edgeDistances, sourceIndex, includePrevious, targetIndexes) {
        if (!Number.isInteger(sourceIndex) || sourceIndex < 0 || sourceIndex >= nodeCount) {
            throw new RangeError('Chỉ số nút bắt đầu không hợp lệ.');
        }
        const distances = new Float64Array(nodeCount);
        distances.fill(Number.POSITIVE_INFINITY);
        const previous = includePrevious ? new Int32Array(nodeCount) : null;
        if (previous) previous.fill(-1);
        distances[sourceIndex] = 0;
        const pendingTargets = targetIndexes ? new Set(targetIndexes) : null;
        if (pendingTargets) pendingTargets.delete(sourceIndex);
        if (pendingTargets && !pendingTargets.size) return { distances, previous };

        const heap = {
            nodes: new Int32Array(1024),
            distances: new Float64Array(1024),
            size: 0
        };
        pushHeap(heap, sourceIndex, 0);

        while (heap.size) {
            const current = popHeap(heap);
            if (current.distance > distances[current.node]) continue;
            if (pendingTargets && pendingTargets.delete(current.node) && !pendingTargets.size) break;
            for (let edgeIndex = offsets[current.node]; edgeIndex < offsets[current.node + 1]; edgeIndex += 1) {
                const next = targets[edgeIndex];
                const nextDistance = current.distance + edgeDistances[edgeIndex];
                if (nextDistance >= distances[next]) continue;
                distances[next] = nextDistance;
                if (previous) previous[next] = current.node;
                pushHeap(heap, next, nextDistance);
            }
        }

        return { distances, previous };
    }

    return { runDijkstra };
}));
