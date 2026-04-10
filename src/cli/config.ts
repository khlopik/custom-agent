import { ValidatorOptions } from "../validators/validatorsFactory";

export interface CLIDetailConfig {
  validationResults: boolean;
  inputOutput: boolean;
  processingMetrics: boolean;
  fullDialogue: boolean;
}

export interface CLIOptions {
  detailConfig: CLIDetailConfig;
  validatorOptions: ValidatorOptions;
}

export const defaultDetailConfig: CLIDetailConfig = {
  validationResults: true,
  inputOutput: true,
  processingMetrics: true,
  fullDialogue: true,
};

export const minimalDetailConfig: CLIDetailConfig = {
  validationResults: false,
  inputOutput: false,
  processingMetrics: false,
  fullDialogue: false,
};

export const verboseDetailConfig: CLIDetailConfig = {
  validationResults: true,
  inputOutput: true,
  processingMetrics: true,
  fullDialogue: true,
};

export function createCLIOptions(config: Partial<CLIOptions> = {}): CLIOptions {
  const detailConfig = config.detailConfig || defaultDetailConfig;

  return {
    detailConfig,
    validatorOptions: {
      enableLogging: true,
      detailedLogging: {
        showResults: detailConfig.validationResults,
        showMetrics: detailConfig.processingMetrics,
      },
      ...config.validatorOptions,
    },
  };
}
