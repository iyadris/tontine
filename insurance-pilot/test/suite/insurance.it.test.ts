import { InsuranceIntegrationTester } from "../tester/insurance-integration-tester";
import { insuranceUseCase } from "../usecase/insurance-use-case";

insuranceUseCase("InsuranceUseCaseIT", () => new InsuranceIntegrationTester());
