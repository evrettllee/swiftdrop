import type { HEALTH_CHECK_STATE, HEALTH_STATUS } from '../constants/health.constants';

export type HealthStatusValue = (typeof HEALTH_STATUS)[keyof typeof HEALTH_STATUS];
export type DependencyState = (typeof HEALTH_CHECK_STATE)[keyof typeof HEALTH_CHECK_STATE];

export type LivenessResponse = {
  status: typeof HEALTH_STATUS.OK;
};

export type ReadinessChecks = {
  database: DependencyState;
  storage: DependencyState;
};

export type ReadinessResponse = {
  status: HealthStatusValue;
  checks: ReadinessChecks;
};
