## What changed and why

## Definition of Done
- [ ] Acceptance criteria from the request are met and described above
- [ ] New/changed behaviour has automated tests (unit for logic in `lib.js`, E2E for user flows)
- [ ] A bug fix comes with a regression test that failed before the fix
- [ ] `npm test` passes locally (unit + E2E on Android and desktop) and CI is green
- [ ] No console errors; no new network hosts beyond the CSP allowlist
- [ ] Data stays encrypted; no plaintext in IndexedDB/localStorage
- [ ] Works at 360 px width, light and dark theme, touch targets ≥ 40 px
- [ ] `sw.js` cache version bumped if shipped files changed; new files added to `SHELL`
- [ ] README / CLAUDE.md updated if usage or rules changed
