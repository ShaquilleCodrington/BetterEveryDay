import type { InvoiceData } from "./types";
// 2026-12-04: templates and the logo.
import { useRef, useState } from "react";
import { INVOICE_ACCENTS, INVOICE_TEMPLATES, getInvoiceAccent, getTemplateId, withAccent, withTemplate } from "./invoiceTemplates";
import { LOGO_ACCEPT, saveLogoFile } from "./invoiceLogo";

interface InvoiceEditorProps {
    invoice: InvoiceData;
    onChange: (invoice: InvoiceData) => void;
    // 2026-12-04: the open invoice's logo picture (null: none or not
    // on this device; undefined: loading).
    logo?: string | null;
}

export default function InvoiceEditor({
    invoice,
    onChange,
    logo,
}: InvoiceEditorProps) {
    // 2026-12-04: the logo picker.
    const logoInput = useRef<HTMLInputElement>(null);
    const [logoMessage, setLogoMessage] = useState<string | null>(null);
    const templateId = getTemplateId(invoice);

    async function handleLogoFile(file: File | undefined) {
        if (!file) return;

        setLogoMessage("Adding the logo…");
        const result = await saveLogoFile(file);

        if (!result.ok) {
            setLogoMessage(result.message);
            return;
        }

        setLogoMessage(null);
        onChange({ ...invoice, logoId: result.logoId });
    }

    function updateBusiness(field: keyof InvoiceData["business"], value: string) {
        onChange({
            ...invoice,
            business: {
                ...invoice.business,
                [field]: value,
            },
        });
    }

    function updateCustomer(field: keyof InvoiceData["customer"], value: string) {
        onChange({
            ...invoice,
            customer: {
                ...invoice.customer,
                [field]: value,
            },
        });
    }

    function updateItem(
        itemId: string,
        field: "description" | "quantity" | "unitPrice",
        value: string
    ) {
        onChange({
            ...invoice,
            items: invoice.items.map((item) =>
                item.id === itemId
                    ? {
                          ...item,
                          [field]:
                              field === "description"
                                  ? value
                                  : Number(value),
                      }
                    : item
            ),
        });
    }

    function addItem() {
        onChange({
            ...invoice,
            items: [
                ...invoice.items,
                {
                    id: crypto.randomUUID(),
                    description: "",
                    quantity: 1,
                    unitPrice: 0,
                },
            ],
        });
    }

    function removeItem(itemId: string) {
        onChange({
            ...invoice,
            items: invoice.items.filter((item) => item.id !== itemId),
        });
    }

    return (
        <section className="invoice-editor">
            <div className="compose-form">
                <h2>Invoice</h2>

                {/* 2026-12-04: Template. Same information, another layout. */}
                <div className="editor-section">
                    <h3>Template</h3>

                    <div className="invoice-template-picker" role="radiogroup" aria-label="Invoice template">
                        {INVOICE_TEMPLATES.map((template) => (
                            <button
                                key={template.id}
                                type="button"
                                role="radio"
                                aria-checked={template.id === templateId}
                                className={`invoice-template-option${template.id === templateId ? " active" : ""}`}
                                onClick={() => onChange(withTemplate(invoice, template.id))}
                            >
                                <span>{template.name}</span>
                                <small>{template.description}</small>
                            </button>
                        ))}
                    </div>

                    {/* 2026-12-04: Modern's colour (band, table header, total). */}
                    {templateId === "modern" && (
                        <div className="invoice-accent-picker">
                            <span className="invoice-accent-label">Colour</span>
                            <div className="invoice-accent-swatches" role="radiogroup" aria-label="Invoice colour">
                                {INVOICE_ACCENTS.map((accent) => (
                                    <button
                                        key={accent.color}
                                        type="button"
                                        role="radio"
                                        aria-checked={getInvoiceAccent(invoice).toLowerCase() === accent.color}
                                        aria-label={accent.name}
                                        title={accent.name}
                                        className="invoice-accent-swatch"
                                        style={{ background: accent.color }}
                                        onClick={() => onChange(withAccent(invoice, accent.color))}
                                    />
                                ))}
                                <label className="invoice-accent-custom" title="Any colour">
                                    <input
                                        type="color"
                                        value={getInvoiceAccent(invoice)}
                                        onChange={(event) => onChange(withAccent(invoice, event.target.value))}
                                        aria-label="Any colour"
                                    />
                                    Custom
                                </label>
                            </div>
                        </div>
                    )}
                </div>

                {/* 2026-12-04: Logo (optional). */}
                <div className="editor-section">
                    <h3>Logo</h3>

                    <div className="invoice-logo-editor">
                        {invoice.logoId && logo && (
                            <img className="invoice-logo-thumb" src={logo} alt="Business logo" />
                        )}
                        {invoice.logoId && logo === null && (
                            <span className="invoice-logo-missing">
                                This invoice's logo isn't on this device.
                            </span>
                        )}

                        <button type="button" onClick={() => logoInput.current?.click()}>
                            {invoice.logoId ? "Replace Logo" : "Add Logo"}
                        </button>

                        {invoice.logoId && (
                            <button
                                type="button"
                                onClick={() => {
                                    setLogoMessage(null);
                                    onChange({ ...invoice, logoId: undefined });
                                }}
                            >
                                Remove Logo
                            </button>
                        )}

                        <input
                            ref={logoInput}
                            type="file"
                            accept={LOGO_ACCEPT}
                            hidden
                            onChange={(event) => {
                                handleLogoFile(event.target.files?.[0]);
                                event.target.value = "";
                            }}
                        />
                    </div>

                    {logoMessage && (
                        <span role="status" className="invoice-logo-message">{logoMessage}</span>
                    )}
                </div>

                {/* Person / Business */}
                <div className="editor-section">
                    <h3>Person / Business</h3>

                    <label>
                        Name
                        <input
                            type="text"
                            value={invoice.business.name}
                            onChange={(event) =>
                                updateBusiness("name", event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Address
                        <input
                            type="text"
                            value={invoice.business.address}
                            onChange={(event) =>
                                updateBusiness("address", event.target.value)
                            }
                        />
                    </label>

                    <label>
                        City
                        <input
                            type="text"
                            value={invoice.business.city}
                            onChange={(event) =>
                                updateBusiness("city", event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Phone
                        <input
                            type="text"
                            value={invoice.business.number}
                            onChange={(event) =>
                                updateBusiness("number", event.target.value)
                            }
                        />
                    </label>
                </div>

                {/* Invoice */}
                <div className="editor-section">
                    <h3>Invoice Information</h3>

                    <label>
                        Invoice Number
                        <input
                            type="text"
                            value={invoice.invoiceNumber}
                            onChange={(event) =>
                                onChange({
                                    ...invoice,
                                    invoiceNumber: event.target.value,
                                })
                            }
                        />
                    </label>

                    <label>
                        Date
                        <input
                            type="date"
                            value={invoice.date}
                            onChange={(event) =>
                                onChange({
                                    ...invoice,
                                    date: event.target.value,
                                })
                            }
                        />
                    </label>
                </div>

                {/* Customer */}
                <div className="editor-section">
                    <h3>Customer</h3>

                    <label>
                        Name
                        <input
                            type="text"
                            value={invoice.customer.name}
                            onChange={(event) =>
                                updateCustomer("name", event.target.value)
                            }
                        />
                    </label>

                    <label>
                        Address
                        <input
                            type="text"
                            value={invoice.customer.address}
                            onChange={(event) =>
                                updateCustomer("address", event.target.value)
                            }
                        />
                    </label>

                    <label>
                        City
                        <input
                            type="text"
                            value={invoice.customer.city}
                            onChange={(event) =>
                                updateCustomer("city", event.target.value)
                            }
                        />
                    </label>
                    <label>
                        Phone
                        <input
                            type="text"
                            value={invoice.customer.number}
                            onChange={(event) =>
                                updateCustomer("number", event.target.value)
                            }
                        />
                    </label>
                </div>

                {/* Items */}
                <div className="editor-section">
                    <h3>Items</h3>

                    

                    {invoice.items.map((item) => (
                        <div className="item-row" key={item.id}>
                            <label>
                                Description
                            <input
                                type="text"
                                value={item.description}
                                placeholder="Description"
                                onChange={(event) =>
                                    updateItem(
                                        item.id,
                                        "description",
                                        event.target.value
                                    )
                                }
                            />
                            </label>

                            <label>
                                Quantity

                            <input
                                type="number"
                                min="0"
                                value={item.quantity}
                                onChange={(event) =>
                                    updateItem(
                                        item.id,
                                        "quantity",
                                        event.target.value
                                    )
                                }
                            />
                             </label>

                            <label>
                                Unit Price

                            <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.unitPrice}
                                onChange={(event) =>
                                    updateItem(
                                        item.id,
                                        "unitPrice",
                                        event.target.value
                                    )
                                }
                            />
                            </label>

                            <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                aria-label="Remove item"
                            >
                                ×
                            </button>
                        </div>
                    ))}

                    <button
                        type="button"
                        onClick={addItem}
                    >
                        Add Item
                    </button>
                </div>
            </div>
        </section>
    );
}