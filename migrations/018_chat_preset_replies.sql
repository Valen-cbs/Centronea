INSERT INTO configuracion (clave, valor)
VALUES ('agent_chat_replies', jsonb_build_object(
  'stock', 'Te muestro algunas opciones disponibles en Centronea.',
  'stockEmpty', 'En este momento no hay vehículos publicados en el catálogo.',
  'stockNoHighlights', 'Podés consultar los vehículos publicados en el catálogo. Si me contás qué tipo de auto buscás o tu presupuesto, te ayudo a encontrar opciones.',
  'stockFollowUp', '¿Qué tipo de vehículo buscás o qué presupuesto tenés en mente?',
  'financing', 'La financiación se evalúa caso por caso. El anticipo, las cuotas y la aprobación se confirman en la agencia. Si me decís qué auto te interesa, puedo ayudarte a revisar si tiene condiciones publicadas.',
  'warranty', 'La garantía, el estado mecánico y la documentación se confirman para cada usado. Si te interesa una unidad, podemos orientarte sobre su ficha y coordinar para que la revises en la agencia.',
  'tradeIn', 'Sí, podemos evaluar tu usado como parte de pago. La tasación se hace en la agencia. Contame la marca, el modelo, el año y el kilometraje de tu auto para orientarte.',
  'vehiclePriceUnavailable', 'El precio de esta unidad está a consultar.',
  'vehicleFinancing', 'La financiación se evalúa caso por caso. El anticipo, las cuotas y la aprobación se confirman en la agencia.',
  'vehicleFinancingPublished', 'La aprobación y las condiciones definitivas se confirman en la agencia.',
  'vehicleTradeIn', 'Podemos evaluar tu usado como parte de pago por este auto. La tasación se hace en la agencia. Contame la marca, el modelo, el año y el kilometraje de tu usado.',
  'vehicleVisit', 'Sí, podés coordinar una visita para ver esta unidad. [Hablar con Miguel por WhatsApp](whatsapp:miguel)',
  'vehicleWarranty', 'La garantía, el estado mecánico y la documentación de esta unidad se confirman en la agencia. Podés pedir que te indiquen qué comprobantes están disponibles para revisar durante la visita.',
  'vehicleUnavailable', 'No pude verificar que esta unidad siga disponible en el catálogo. ¿Querés que te ayude a buscar otras opciones?'
)::text)
ON CONFLICT (clave) DO NOTHING;
