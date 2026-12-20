import { InsuranceUnitTester } from "../tester/insurance-unit-tester";
import { insuranceUseCase } from "../usecase/insurance-use-case";

insuranceUseCase("InsuranceUseCaseUT", () => new InsuranceUnitTester());
