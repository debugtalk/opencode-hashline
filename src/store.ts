import { InMemorySnapshotStore } from "./core/snapshots";

export function createSnapshotStore(): InMemorySnapshotStore {
	return new InMemorySnapshotStore();
}
