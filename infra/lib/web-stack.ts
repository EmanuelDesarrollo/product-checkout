import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import {
  AllowedMethods,
  Distribution,
  HeadersFrameOption,
  HeadersReferrerPolicy,
  HttpVersion,
  PriceClass,
  ResponseHeadersPolicy,
  ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { S3BucketOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { BlockPublicAccess, Bucket, BucketEncryption } from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, CacheControl, Source } from 'aws-cdk-lib/aws-s3-deployment';
import type { Construct } from 'constructs';
import * as path from 'node:path';
import { RESOURCE_PREFIX } from './data-stack';

export interface WebStackProps extends StackProps {
  /** Carpeta del build de Vite (apps/web/dist). */
  webAssetsPath: string;
  /**
   * Orígenes a los que el navegador puede llamar (connect-src de la CSP): la API y el
   * proveedor de pagos (tokenización). Llegan por config al sintetizar, nunca en el código.
   */
  connectSources: string[];
}

/** CSP del sitio: solo recursos propios, y fetch solo a la API y al proveedor. */
export const contentSecurityPolicy = (connectSources: string[]) =>
  [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${connectSources.join(' ')}`.trim(),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');

/**
 * Front estático: bucket S3 privado servido solo por CloudFront (OAC), con headers de
 * seguridad en todas las respuestas y fallback a index.html para las rutas de la SPA.
 */
export class WebStack extends Stack {
  /** https://xxxx.cloudfront.net: lo usa el ApiStack para el CORS. */
  readonly url: string;

  constructor(scope: Construct, id: string, props: WebStackProps) {
    super(scope, id, props);

    // Privado y cifrado: nadie lo lee directo, solo CloudFront.
    const bucket = new Bucket(this, 'WebBucket', {
      blockPublicAccess: BlockPublicAccess.BLOCK_ALL,
      encryption: BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      // Solo hay archivos del build: se pueden regenerar, así que se borran con el stack.
      removalPolicy: RemovalPolicy.DESTROY,
      autoDeleteObjects: true,
    });

    const headers = new ResponseHeadersPolicy(this, 'SecurityHeaders', {
      responseHeadersPolicyName: `${RESOURCE_PREFIX}-security-headers`,
      securityHeadersBehavior: {
        contentSecurityPolicy: {
          contentSecurityPolicy: contentSecurityPolicy(props.connectSources),
          override: true,
        },
        strictTransportSecurity: {
          accessControlMaxAge: Duration.days(730),
          includeSubdomains: true,
          preload: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
      },
      customHeadersBehavior: {
        customHeaders: [
          {
            header: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
            override: true,
          },
          { header: 'Cross-Origin-Opener-Policy', value: 'same-origin', override: true },
          { header: 'Cross-Origin-Resource-Policy', value: 'same-origin', override: true },
        ],
      },
    });

    const distribution = new Distribution(this, 'WebDistribution', {
      comment: `${RESOURCE_PREFIX} web`,
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: AllowedMethods.ALLOW_GET_HEAD,
        responseHeadersPolicy: headers,
        compress: true,
      },
      // Rutas de la SPA (/products/:id, /checkout/status): S3 responde 403 porque el
      // archivo no existe; se sirve index.html y React Router resuelve la ruta.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 200,
        responsePagePath: '/index.html',
        ttl: Duration.seconds(0),
      })),
      // Sin minimumProtocolVersion: con el dominio *.cloudfront.net CloudFront la ignora
      // (solo aplica con un certificado propio). Ver README.
      httpVersion: HttpVersion.HTTP2_AND_3,
      // Norteamérica y Europa: suficiente para la prueba y el más barato.
      priceClass: PriceClass.PRICE_CLASS_100,
    });

    // JS y CSS de Vite llevan hash en el nombre: se cachean un año sin revalidar.
    const assets = new BucketDeployment(this, 'DeployAssets', {
      sources: [Source.asset(path.join(props.webAssetsPath, 'assets'))],
      destinationBucket: bucket,
      destinationKeyPrefix: 'assets/',
      cacheControl: [CacheControl.fromString('public, max-age=31536000, immutable')],
    });
    // Las imágenes no llevan hash: un día de caché.
    const images = new BucketDeployment(this, 'DeployImages', {
      sources: [Source.asset(path.join(props.webAssetsPath, 'images'))],
      destinationBucket: bucket,
      destinationKeyPrefix: 'images/',
      cacheControl: [CacheControl.fromString('public, max-age=86400')],
    });
    // index.html (y lo demás de la raíz) no se cachea: cada despliegue se ve de inmediato.
    const root = new BucketDeployment(this, 'DeployRoot', {
      sources: [Source.asset(props.webAssetsPath, { exclude: ['assets', 'images'] })],
      destinationBucket: bucket,
      cacheControl: [CacheControl.fromString('no-cache')],
      // Cada carpeta la maneja su propio despliegue: este no borra lo de los otros.
      prune: false,
      distribution,
      distributionPaths: ['/*'],
    });
    // Primero los archivos que index.html referencia, para no servir enlaces rotos.
    root.node.addDependency(assets, images);

    this.url = `https://${distribution.distributionDomainName}`;
    new CfnOutput(this, 'WebUrl', { value: this.url });
  }
}
