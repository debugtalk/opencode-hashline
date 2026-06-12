import { InMemorySnapshotStore } from "./core/snapshots";

const SNAPSHOT_MAX_BYTES = 4 * 1024 * 1024;

export function createSnapshotStore(): InMemorySnapshotStore {
	return new InMemorySnapshotStore();
}
