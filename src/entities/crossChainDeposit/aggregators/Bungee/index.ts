import axios, { AxiosInstance } from 'axios';
import { Address, Hex, isAddressEqual, zeroAddress } from 'viem';
import { arbitrum, bsc, hyperEvm } from 'viem/chains';
import { getBnbOftAddress, getHypeOftAddress } from '../../../../addresses';
import { DepositBoxFactoryContract } from '../../../../contracts/deposit-box-factory';
import { Token, TokenAmount } from '../../../token/Token';
import {
  AggregatorHelper,
  AggregatorName,
  AggregatorResult,
  AggregatorRoute,
  AggregatorRouteStatus,
  AggregatorSwapData,
  AggregatorTransferData,
  QuoteDepositParams,
  QuoteWithdrawParams,
} from '../../AggregatorHelper';
import { classifyAggregatorError } from '../../AggregatorHelperErrors';
import { BOROS_PROCESSING_s, BUNGEE_LOGO_URI } from '../../constants';
import { ensureCalldataHasBoxAddress, ensureDepositBoxAddress } from '../../helpers/utils';
import { fromBungeeAddress, toBungeeAddress } from './address';
import {
  BUNGEE_API,
  BungeeAutoRoute,
  BungeeQuoteRequest,
  BungeeQuoteResponse,
  BungeeRequestStatus,
  BungeeStatusResponse,
  BungeeToken,
} from './types';

type ResolvedDepositParams = QuoteDepositParams & {
  toChainId: number;
  toToken: Address;
  finalToken: Address;
};

function wrapQuoteDeposit<T>(params: QuoteDepositParams, callback: (resolved: ResolvedDepositParams) => T): T {
  const { toToken, fromChainId } = params;

  if (isAddressEqual(toToken, getBnbOftAddress()) && fromChainId !== bsc.id) {
    return callback({ ...params, toChainId: bsc.id, toToken: zeroAddress, finalToken: toToken });
  }

  if (isAddressEqual(toToken, getHypeOftAddress()) && fromChainId !== hyperEvm.id) {
    return callback({ ...params, toChainId: hyperEvm.id, toToken: zeroAddress, finalToken: toToken });
  }

  return callback({ ...params, toChainId: arbitrum.id, toToken: params.toToken, finalToken: params.toToken });
}

function createTokenFromBungee(token: BungeeToken, priceInUsd?: number): Token {
  return new Token(
    token.chainId,
    fromBungeeAddress(token.address),
    token.decimals,
    token.symbol,
    token.name,
    token.logoURI ?? token.icon,
    priceInUsd
  );
}

function createTokenAmountFromBungee(token: BungeeToken, amount: string, priceInUsd?: number): TokenAmount {
  return new TokenAmount(createTokenFromBungee(token, priceInUsd), BigInt(amount));
}

export class BungeeDepositResult implements AggregatorResult {
  private readonly aggregatorHelper: BungeeAggregatorHelper;

  routes: AggregatorRoute[];
  private rawResult: BungeeAutoRoute[];
  private req: BungeeQuoteRequest;
  private inputToken: BungeeToken;
  private finalToken: Address;

  constructor(params: {
    req: BungeeQuoteRequest;
    res: NonNullable<BungeeQuoteResponse['result']>;
    aggregatorHelper: BungeeAggregatorHelper;
    finalToken: Address;
  }) {
    const { req, res, aggregatorHelper, finalToken } = params;
    this.req = req;
    this.rawResult = res.autoRoutes ?? [];
    this.aggregatorHelper = aggregatorHelper;
    this.inputToken = res.input.token;
    this.finalToken = finalToken;

    this.routes = this.rawResult.map((route) => ({
      id: route.quoteId,
      inputTokenAmount: createTokenAmountFromBungee(res.input.token, res.input.amount, res.input.priceInUsd),
      outputTokenAmount: createTokenAmountFromBungee(route.output.token, route.output.amount, route.output.priceInUsd),
      minOutputTokenAmount: createTokenAmountFromBungee(
        route.output.token,
        route.output.minAmountOut,
        route.output.priceInUsd
      ),
      steps: [
        {
          fromTokenAmount: createTokenAmountFromBungee(res.input.token, res.input.amount, res.input.priceInUsd),
          toTokenAmount: createTokenAmountFromBungee(route.output.token, route.output.amount, route.output.priceInUsd),
          executionDuration: route.estimatedTime + BOROS_PROCESSING_s,
          feeCosts: route.routeDetails.routeFee
            ? [
                {
                  name: 'Bridge Fee',
                  amountUSD: route.routeDetails.routeFee.feeInUsd,
                },
              ]
            : [],
          gasCosts:
            route.gasFee == null
              ? []
              : [
                  {
                    tokenAmount: createTokenAmountFromBungee(route.gasFee.gasToken, route.gasFee.estimatedFee),
                    amountUSD: route.gasFee.feeInUsd,
                  },
                ],
          tool: {
            key: route.routeDetails.name.toLowerCase().replace(/\s+/g, '-'),
            name: route.routeDetails.name,
            logoURI: route.routeDetails.logoURI !== '' ? route.routeDetails.logoURI : BUNGEE_LOGO_URI,
          },
        },
      ],
    }));
  }

  getAggregatorName(): AggregatorName {
    return AggregatorName.BUNGEE;
  }

  getRouteData = async (
    routeId: string
  ): Promise<{ transferData: AggregatorTransferData; swapData: AggregatorSwapData }> => {
    const route = this.rawResult.find((route) => route.quoteId === routeId);
    if (route == null) {
      throw new Error(`Route not found: ${routeId}`);
    }
    if (route.txData == null) {
      throw new Error(`Route has no tx data: ${routeId}`);
    }

    ensureCalldataHasBoxAddress(route.txData.data, this.req.receiverAddress);
    return {
      transferData: {
        aggregatorName: AggregatorName.BUNGEE,
        approvalAddress: route.approvalData?.spenderAddress ?? zeroAddress,
        calldata: route.txData.data,
        value: BigInt(route.txData.value),
        from: this.req.userAddress,
        to: route.txData.to,
        chainId: route.txData.chainId,
      },
      swapData: {
        tokenSpent: this.finalToken,
        amountSpent: BigInt(route.output.amount),
        minAmountSpent: BigInt(route.output.minAmountOut),
        extRouter: zeroAddress,
        extCalldata: '0x',
      },
    };
  };
}

export class BungeeWithdrawResult implements AggregatorResult {
  private readonly aggregatorHelper: BungeeAggregatorHelper;

  routes: AggregatorRoute[];
  private rawResult: BungeeAutoRoute[];
  private req: BungeeQuoteRequest;

  constructor(params: {
    req: BungeeQuoteRequest;
    res: NonNullable<BungeeQuoteResponse['result']>;
    aggregatorHelper: BungeeAggregatorHelper;
  }) {
    const { req, res, aggregatorHelper } = params;
    this.req = req;
    this.rawResult = res.autoRoutes ?? [];
    this.aggregatorHelper = aggregatorHelper;

    this.routes = this.rawResult.map((route) => ({
      id: route.quoteId,
      inputTokenAmount: createTokenAmountFromBungee(res.input.token, res.input.amount, res.input.priceInUsd),
      outputTokenAmount: createTokenAmountFromBungee(route.output.token, route.output.amount, route.output.priceInUsd),
      minOutputTokenAmount: createTokenAmountFromBungee(
        route.output.token,
        route.output.minAmountOut,
        route.output.priceInUsd
      ),
      steps: [
        {
          fromTokenAmount: createTokenAmountFromBungee(res.input.token, res.input.amount, res.input.priceInUsd),
          toTokenAmount: createTokenAmountFromBungee(route.output.token, route.output.amount, route.output.priceInUsd),
          executionDuration: route.estimatedTime,
          feeCosts: route.routeDetails.routeFee
            ? [
                {
                  name: 'Bridge Fee',
                  amountUSD: route.routeDetails.routeFee.feeInUsd,
                },
              ]
            : [],
          gasCosts:
            route.gasFee == null
              ? []
              : [
                  {
                    tokenAmount: createTokenAmountFromBungee(route.gasFee.gasToken, route.gasFee.estimatedFee),
                    amountUSD: route.gasFee.feeInUsd,
                  },
                ],
          tool: {
            key: route.routeDetails.name.toLowerCase().replace(/\s+/g, '-'),
            name: route.routeDetails.name,
            logoURI: route.routeDetails.logoURI !== '' ? route.routeDetails.logoURI : BUNGEE_LOGO_URI,
          },
        },
      ],
    }));
  }

  getAggregatorName(): AggregatorName {
    return AggregatorName.BUNGEE;
  }

  getRouteData = async (routeId: string): Promise<{ transferData: AggregatorTransferData }> => {
    const route = this.rawResult.find((route) => route.quoteId === routeId);
    if (route == null) {
      throw new Error(`Route not found: ${routeId}`);
    }

    if (route.txData == null) {
      throw new Error(`Route has no tx data: ${routeId}`);
    }

    return {
      transferData: {
        aggregatorName: AggregatorName.BUNGEE,
        approvalAddress: route.approvalData?.spenderAddress ?? zeroAddress,
        calldata: route.txData.data,
        value: BigInt(route.txData.value),
        from: this.req.userAddress,
        to: route.txData.to,
        chainId: route.txData.chainId,
      },
    };
  };
}

export class BungeeAggregatorHelper implements AggregatorHelper {
  aggregatorName = AggregatorName.BUNGEE;

  private readonly axios: AxiosInstance;

  constructor(
    private readonly depositBoxFactoryContract: DepositBoxFactoryContract,
    private readonly apiUrl: string = BUNGEE_API
  ) {
    this.axios = axios.create();
  }

  async quoteDeposit(params: QuoteDepositParams): Promise<BungeeDepositResult> {
    return wrapQuoteDeposit(params, async (resolved) => {
      const { box } = await this.depositBoxFactoryContract.computeDepositBox(params.fromAddress, params.boxId);

      const callParams: BungeeQuoteRequest = {
        originChainId: params.fromChainId,
        destinationChainId: resolved.toChainId,
        inputToken: toBungeeAddress(params.fromToken),
        outputToken: toBungeeAddress(resolved.toToken),
        inputAmount: params.fromAmount.toString(),
        userAddress: params.fromAddress,
        receiverAddress: box,
        enableManual: false,
        enableMultipleAutoRoutes: true,
        useInbox: true,
        slippage: params.slippage * 100, // Bungee uses percentage format (0.5 = 0.5%), SDK uses decimal (0.005 = 0.5%)
      };

      ensureDepositBoxAddress(callParams.userAddress, params.boxId, callParams.receiverAddress);

      try {
        const { data } = await this.axios.get<BungeeQuoteResponse>(`${this.apiUrl}/api/v1/bungee/quote`, {
          params: callParams,
        });

        if (data.result == null) {
          throw new Error(data.message);
        }

        return new BungeeDepositResult({
          req: callParams,
          res: data.result,
          aggregatorHelper: this,
          finalToken: resolved.finalToken,
        });
      } catch (error) {
        throw classifyAggregatorError(
          AggregatorName.BUNGEE,
          error,
          [500, 502, 503, 504],
          'quote',
          callParams,
          () => undefined
        );
      }
    });
  }

  async quoteWithdraw(params: QuoteWithdrawParams): Promise<BungeeWithdrawResult> {
    const callParams: BungeeQuoteRequest = {
      originChainId: arbitrum.id,
      destinationChainId: params.toChainId,
      inputToken: toBungeeAddress(params.fromToken),
      outputToken: toBungeeAddress(params.toToken),
      inputAmount: params.fromAmount.toString(),
      userAddress: params.fromAddress,
      receiverAddress: params.fromAddress,
      enableManual: false,
      enableMultipleAutoRoutes: true,
      useInbox: true,
      slippage: params.slippage * 100, // Bungee uses percentage format (0.5 = 0.5%), SDK uses decimal (0.005 = 0.5%)
    };

    try {
      const { data } = await this.axios.get<BungeeQuoteResponse>(`${this.apiUrl}/api/v1/bungee/quote`, {
        params: callParams,
      });

      if (data.result == null) {
        throw new Error(data.message);
      }

      return new BungeeWithdrawResult({ req: callParams, res: data.result, aggregatorHelper: this });
    } catch (error) {
      throw classifyAggregatorError(
        AggregatorName.BUNGEE,
        error,
        [500, 502, 503, 504],
        'quoteWithdraw',
        callParams,
        () => undefined
      );
    }
  }

  async getRouteStatus(txHash: Hex, options?: { fromChain: number }): Promise<AggregatorRouteStatus> {
    try {
      const { data } = await this.axios.get<BungeeStatusResponse>(`${this.apiUrl}/api/v1/bungee/status`, {
        params: { txHash, originChainId: options?.fromChain },
      });

      if (!data.result?.length) {
        return AggregatorRouteStatus.NOT_FOUND;
      }

      const status = data.result[0];
      // Check destination status first, then origin
      if (status.destinationData.status === BungeeRequestStatus.COMPLETED) {
        return AggregatorRouteStatus.DONE;
      }
      if (
        status.originData.status === BungeeRequestStatus.FAILED ||
        status.destinationData.status === BungeeRequestStatus.FAILED
      ) {
        return AggregatorRouteStatus.FAILED;
      }
      return AggregatorRouteStatus.PENDING;
    } catch (error) {
      throw classifyAggregatorError(
        AggregatorName.BUNGEE,
        error,
        [500, 502, 503, 504],
        'getRouteStatus',
        { txHash },
        () => undefined
      );
    }
  }
}
