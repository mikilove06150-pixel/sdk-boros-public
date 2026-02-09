import { Hex, isAddressEqual } from 'viem';
import { arbitrum, bsc, hyperEvm } from 'viem/chains';
import { getBnbOftAddress, getDepositBoxFactoryAddress, getHypeOftAddress } from '../../addresses';
import { BorosCoreSdk, getCoreSdk, getPendleV2Sdk } from '../../backend/secrettune/module';
import { ChainId } from '../../common/chainId';
import { ContractsFactory } from '../../contracts/contracts.factory';
import { DepositBoxFactoryContract } from '../../contracts/deposit-box-factory';
import { TokenId } from '../../types';
import { Token } from '../token';
import {
  AggregatorHelper,
  AggregatorName,
  AggregatorResult,
  AggregatorRouteStatus,
  QuoteWithdrawParams,
} from './AggregatorHelper';
import { BorosLzBridgeHelper } from './aggregators/Boros';
import { BungeeAggregatorHelper } from './aggregators/Bungee';
import { LifiAggregatorHelper } from './aggregators/Lifi';
import { PendleSwapHelper } from './aggregators/Pendle';
import { TokenHelper } from './helpers/TokenHelper';

export class Withdrawer {
  private readonly coreSdk: BorosCoreSdk;
  private readonly contractsFactory: ContractsFactory;
  private readonly depositBoxFactoryContract: DepositBoxFactoryContract;
  private readonly tokenHelper: TokenHelper;

  readonly lifiAggregatorHelper: LifiAggregatorHelper;
  readonly bungeeAggregatorHelper: BungeeAggregatorHelper;
  readonly pendleSwapHelper: PendleSwapHelper;
  readonly borosLzBridgeHelper: BorosLzBridgeHelper;

  constructor(rpcUrls: string[]) {
    this.coreSdk = getCoreSdk();
    this.contractsFactory = new ContractsFactory(rpcUrls);
    this.depositBoxFactoryContract = this.contractsFactory.getDepositBoxFactoryContract(getDepositBoxFactoryAddress());
    this.tokenHelper = new TokenHelper(this.coreSdk);
    this.lifiAggregatorHelper = new LifiAggregatorHelper(
      this.contractsFactory.getDepositBoxFactoryContract(getDepositBoxFactoryAddress())
    );
    this.bungeeAggregatorHelper = new BungeeAggregatorHelper(
      this.contractsFactory.getDepositBoxFactoryContract(getDepositBoxFactoryAddress())
    );
    this.pendleSwapHelper = new PendleSwapHelper(
      getPendleV2Sdk(),
      this.coreSdk,
      this.contractsFactory.getRpcClient(),
      this.tokenHelper,
      this.depositBoxFactoryContract
    );
    this.borosLzBridgeHelper = new BorosLzBridgeHelper(this.coreSdk, this.tokenHelper);
  }

  private getAggregatorHelper(params: QuoteWithdrawParams): AggregatorHelper {
    const { toChainId, fromToken } = params;

    switch (toChainId) {
      case arbitrum.id:
        return this.pendleSwapHelper;
      case bsc.id: {
        const bnbOftAddress = getBnbOftAddress();
        if (isAddressEqual(fromToken, bnbOftAddress)) {
          return this.borosLzBridgeHelper;
        }
        return this.bungeeAggregatorHelper;
      }
      case hyperEvm.id: {
        const hypeOftAddress = getHypeOftAddress();
        if (isAddressEqual(fromToken, hypeOftAddress)) {
          return this.borosLzBridgeHelper;
        }
        return this.bungeeAggregatorHelper;
      }
      default:
        return this.bungeeAggregatorHelper;
    }
  }

  async getRoutes(params: QuoteWithdrawParams): Promise<AggregatorResult> {
    const aggregatorHelper = this.getAggregatorHelper(params);
    return aggregatorHelper.quoteWithdraw(params);
  }

  async getTokens(options?: { dstChainId?: ChainId; srcTokenId?: TokenId }): Promise<Token[]> {
    return this.tokenHelper.getWithdrawerTokens(options);
  }

  async getRouteStatus(
    aggregatorName: AggregatorName,
    txHash: Hex,
    options?: { fromChain: number }
  ): Promise<AggregatorRouteStatus> {
    switch (aggregatorName) {
      case AggregatorName.LIFI:
        return this.lifiAggregatorHelper.getRouteStatus(txHash, options);
      case AggregatorName.BUNGEE:
        return this.bungeeAggregatorHelper.getRouteStatus(txHash, options);
      case AggregatorName.BOROS:
        return this.borosLzBridgeHelper.getRouteStatus(txHash);
      case AggregatorName.PENDLE:
        return this.pendleSwapHelper.getRouteStatus(txHash);
    }
  }
}
