import {
  homepageText,
  type HomepageI18n,
  type PublicKey,
} from '../i18n/homepage'

function pluralKey(rule: Intl.LDMLPluralRule): PublicKey {
  switch (rule) {
    case 'zero':
    case 'two':
    case 'other':
      return 'profilesOther'
    case 'one':
      return 'profilesOne'
    case 'few':
      return 'profilesFew'
    case 'many':
      return 'profilesMany'
    default: {
      const exhaustive: never = rule
      return exhaustive
    }
  }
}

/** "{count} profiles" in the active language, using Intl plural categories. */
export function profileCountText(
  i18n: HomepageI18n,
  code: string,
  count: number
): string {
  let rules: Intl.PluralRules
  try {
    rules = new Intl.PluralRules(code)
  } catch {
    rules = new Intl.PluralRules('en')
  }
  const key = pluralKey(rules.select(count))
  return homepageText(i18n, code, key).replaceAll('{count}', String(count))
}
