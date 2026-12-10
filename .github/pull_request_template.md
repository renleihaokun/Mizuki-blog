## Summary

Describe the problem and the focused change.

## Verification

- [ ] `pnpm check`
- [ ] `pnpm lint`
- [ ] `pnpm check:docs`
- [ ] `pnpm check:styles`
- [ ] `pnpm test-font-compression`
- [ ] `pnpm build`
- [ ] `pnpm verify`

## Checklist

- [ ] No secrets, personal content, photos or identity data added.
- [ ] No new `!important`; CSS debt did not increase.
- [ ] ESLint warnings do not exceed the frozen baseline.
- [ ] Documentation only references real commands, paths and versions.
- [ ] This PR does not restore raw `tsc`, automatic Lighthouse, or performance baseline gates.
