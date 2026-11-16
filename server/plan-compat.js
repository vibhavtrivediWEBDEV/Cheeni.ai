const LEGACY_PLAN_KEYS = {
  daily: 'trial',
  yearly: 'quarterly',
  jobseeker: 'quarterly'
};

export function normalizeLegacyUserPlan(user) {
  if (!user || typeof user !== 'object') return user;

  user.planKey = LEGACY_PLAN_KEYS[user.planKey] || user.planKey;
  if (user.payment) {
    user.payment.planKey = LEGACY_PLAN_KEYS[user.payment.planKey] || user.payment.planKey;
  }

  return user;
}