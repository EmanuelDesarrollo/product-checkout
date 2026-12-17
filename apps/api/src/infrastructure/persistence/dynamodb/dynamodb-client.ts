import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export interface DynamoDbClientConfig {
  region: string;
  /** Solo en local: URL de DynamoDB Local. En AWS se omite. */
  endpoint?: string;
}

/**
 * Crea el DocumentClient compartido por todos los repositorios. El DocumentClient
 * convierte objetos JS a atributos de DynamoDB y viceversa.
 */
export const createDocumentClient = ({
  region,
  endpoint,
}: DynamoDbClientConfig): DynamoDBDocumentClient =>
  DynamoDBDocumentClient.from(new DynamoDBClient({ region, endpoint }), {
    // Los campos opcionales ausentes (p. ej. postalCode) no se escriben en el item.
    marshallOptions: { removeUndefinedValues: true },
  });

/**
 * Indica si una escritura falló porque su condición no se cumplió
 * (p. ej. attribute_not_exists(id) o stock >= :qty). No es un fallo de
 * infraestructura sino una regla de negocio que el repositorio traduce.
 */
export const isConditionalCheckFailed = (error: unknown): boolean =>
  error instanceof Error && error.name === 'ConditionalCheckFailedException';

/**
 * En una condición fallida, DynamoDB devuelve el item actual solo si existía
 * (ReturnValuesOnConditionCheckFailure: ALL_OLD). Permite distinguir "no existe"
 * de "existe pero no cumple la condición" sin una lectura adicional.
 */
export const conditionFailedOnExistingItem = (error: unknown): boolean =>
  isConditionalCheckFailed(error) && (error as { Item?: unknown }).Item !== undefined;
