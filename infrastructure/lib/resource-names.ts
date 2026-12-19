export const resourceName = (stage: string, name: string): string => `ushma-${stage}-${name}`;

export const commonTags = (stage: string): Record<string, string> => ({
  Application: 'Ushma',
  Environment: stage,
  ManagedBy: 'AWS-CDK',
  CostCenter: 'winter-relief-platform',
});
