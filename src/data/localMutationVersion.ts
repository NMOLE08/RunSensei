let version = 0;
export function localMutationVersion(): number { return version; }
export function noteLocalMutation(): void { version++; }
