/**
 * AAMVA Driver's License Parser
 * Parses PDF417 barcode data from driver's licenses according to AAMVA standard
 */

export interface AAMVAFields {
  'Last Name'?: string;
  'First Name'?: string;
  'Middle Name'?: string;
  'License Number'?: string;
  'DOB'?: string;
  'Sex'?: string;
  'Eye Color'?: string;
  'Height'?: string;
  'Address'?: string;
  'City'?: string;
  'State'?: string;
  'ZIP'?: string;
  'Issue Date'?: string;
  'Expiration Date'?: string;
}

/**
 * Parse PDF417 barcode text according to AAMVA standard
 * @param text - Raw PDF417 barcode text
 * @returns Parsed fields or undefined if parsing fails
 */
export function parseAAMVA(text: string): AAMVAFields | undefined {
  const lines = text.split('\n');
  if (lines.length < 5) return undefined;

  const fields: AAMVAFields = {};
  
  const fieldPatterns: Array<{ key: keyof AAMVAFields; regex: RegExp }> = [
    { key: 'Last Name', regex: /^DCS(.+)/ },
    { key: 'First Name', regex: /^DAC(.+)/ },
    { key: 'Middle Name', regex: /^DAD(.+)/ },
    { key: 'License Number', regex: /^DAQ(.+)/ },
    { key: 'DOB', regex: /^DBB(.+)/ },
    { key: 'Sex', regex: /^DBC(.+)/ },
    { key: 'Eye Color', regex: /^DAY(.+)/ },
    { key: 'Height', regex: /^DAU(.+)/ },
    { key: 'Address', regex: /^DAG(.+)/ },
    { key: 'City', regex: /^DAI(.+)/ },
    { key: 'State', regex: /^DAJ(.+)/ },
    { key: 'ZIP', regex: /^DAK(.+)/ },
    { key: 'Issue Date', regex: /^DBD(.+)/ },
    { key: 'Expiration Date', regex: /^DBA(.+)/ },
  ];

  for (const line of lines) {
    for (const { key, regex } of fieldPatterns) {
      const match = line.match(regex);
      if (match) {
        fields[key] = match[1].trim();
      }
    }
  }

  return Object.keys(fields).length > 0 ? fields : undefined;
}
