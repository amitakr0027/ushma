# Backend foundation test boundaries

`domain.test.mts` exercises pure TypeScript validation and workflow rules. It verifies quantity arithmetic, ownership decisions when given a trusted authentication context, and legal state transitions. Repeating a terminal domain transition (such as confirming an already-confirmed delivery) is rejected without applying the quantity change again. That is domain-level duplicate-transition protection only.

These tests do not exercise `Idempotency-Key` lookup, request-hash comparison, persistence retry recovery, or atomic writes. The domain functions do not implement an idempotency store. They also do not prove cross-request concurrency safety or DynamoDB transaction behavior.

When persistence is introduced, add integration tests against DynamoDB Local or an isolated test table. Verify same key and same hash replay the original result, same key with a different hash returns conflict, retry after a committed write recovers the original result, and the mutation plus idempotency record are atomic. Race same-pair reservation claims and same-reservation delivery creation, and race cancellation and receipt confirmation against state changes. Keep these tests separate from the local in-memory unit suite.
