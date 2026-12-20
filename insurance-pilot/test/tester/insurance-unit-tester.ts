import type { InsuranceApis } from "@/insurance/application/api";
import { composeInsurance } from "@/insurance/composition";
import { MemoryUnitOfWork } from "@/insurance/infra/memory/memory-unit-of-work";
import { InsuranceTester } from "./insurance-tester";

/** UT : vrais workflows + adapters SPI en mémoire. */
export class InsuranceUnitTester extends InsuranceTester {
  private readonly uow = new MemoryUnitOfWork();
  protected apis: InsuranceApis = composeInsurance(this.uow, this.clock);

  async clear() {
    this.uow.clear();
    this.resetAliases();
  }
}
