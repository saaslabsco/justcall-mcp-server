import z from "zod";

const CUSTOM_FIELD_ID_REQUIRED = "custom field id is required";

const CustomFieldIdSchema = z.union([
  z.number(),
  z
    .string()
    .regex(/^\d+$/, "custom field id must be numeric")
    .describe("Numeric custom field id"),
]);

export const CustomFieldSchema = z
  .object({
    id: CustomFieldIdSchema.optional().describe(
      "Numeric id of the custom field. Use the key returned by list_salesdialer_custom_fields or get_salesdialer_contact.",
    ),
    key: CustomFieldIdSchema.optional().describe(
      "Alias for id. GET contact and list custom fields return this identifier as key.",
    ),
    value: z
      .union([z.string(), z.number()])
      .describe("Value of the custom field"),
  })
  .refine((field) => field.id !== undefined || field.key !== undefined, {
    message: CUSTOM_FIELD_ID_REQUIRED,
  });

export type CustomFieldInput = z.infer<typeof CustomFieldSchema>;

export type RestCustomField = {
  id: number;
  value: string;
};

export function toRestCustomFields(
  customFields?: CustomFieldInput[],
): RestCustomField[] | undefined {
  if (!customFields) {
    return customFields;
  }

  return customFields.map((field) => {
    const fieldId = field.id ?? field.key;
    if (fieldId === undefined) {
      throw new Error(CUSTOM_FIELD_ID_REQUIRED);
    }

    return {
      id: Number(fieldId),
      value: String(field.value),
    };
  });
}
