export class StorageError extends Error {
  constructor(
    readonly code: string,
    message: string,
    cause?: unknown,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = new.target.name;
  }
}

export class StorageUnavailableError extends StorageError {}

export class StorageObjectNotFoundError extends StorageError {}

export class StorageValidationError extends StorageError {}

export class StorageOperationError extends StorageError {}
