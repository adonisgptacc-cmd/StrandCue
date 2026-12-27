# restore-empty command (T3, recovery code)

Scope: add `restore-empty` to `scripts/backup-restore.sh`; move the `rehearse`
target preflight into `verify_empty_target`; tests and runbooks. Base `a9c5577`.
Authorization: local implementation only. Release HOLD.

Security notes: writes only through `replay_rehearsal`, which rechecks target
identity, database name and emptiness inside one transaction. The source is only
read. No credential is stored or logged by the new code.

Recovery: revert the commit; no schema or hosted state changes. A failed restore
rolls back and leaves the target empty.

Evidence: `docs/verification/2026-12-23-restore-empty-receipt.md`.
Independent review (fresh agent, read-only, container harness run): no path to
writing the source or a non-empty target. Four findings, all corrected: the role
matching requirement was missing, the emptiness wording was too broad, three
guards had no test that failed without them, and a paragraph sat under the wrong
heading. The corrections were checked by removing guards, not reviewed again.

Not covered: the in-session `identity <> source_identity` comparison is
unreachable while the preflight comparison holds and has no direct test. The
emptiness query ignores objects such as collations, publications and large
objects. The reviewer saw a publication or a large object pass it and then fail the
fidelity check and roll back. The query is unchanged.
