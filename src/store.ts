import { InMemorySnapshotStore } from "@oh-my-pi/hashline";

export function createSnapshotStore(): InMemorySnapshotStore {
	return new InMemorySnapshotStore();
}
