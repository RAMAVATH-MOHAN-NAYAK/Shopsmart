// Recognize policy-only requests before calling the catalog or the model.
// Mixed requests can use a supported product brief, never the raw question.
const terms =
  /\b(returns?|refunds?|warrant(?:y|ies)|polic(?:y|ies)|membership|shipping|deliver(?:y|ies)|cancel(?:lations?|led|ed)?|company|shopsmart|handbook|payroll|employees?|reimbursement|leave|annual holidays?|human resources|hr|exchanges?|founder|founded|benefits)\b/i
const shoppingAction =
  /\b(recommend|suggest|compare|buy|cheaper|budget|shop for|looking for|want to purchase)\b/i
const priceLimit = /(?:\b(?:under|below|up to|less than)\s*\$?\s*\d+|\$\s*\d+)/i
export function splitRequest(q) {
  if (!terms.test(q)) return { product: q }
  const segments = q.split(
    /(?:\s+(?:and|also|plus|with its|including|along with)\s+|(?:,(?!\d)|[;?]|\.(?!\d))\s*)/i,
  )
  const index = segments.findIndex((part) => terms.test(part))
  const tail = segments
    .slice(index + 1)
    .join(' and ')
    .trim()
  const front = segments.slice(0, index).join(' and ').trim()
  // Keep units, prices, and shopping filters together when splitting a question.
  let product = front || q
  if (
    !front &&
    tail &&
    !terms.test(tail) &&
    (shoppingAction.test(tail) || priceLimit.test(tail) || /^(find|show|list)\b/i.test(tail))
  )
    product = tail
  const hasShoppingPart =
    product !== q &&
    (priceLimit.test(product) ||
      /\b(find|show|list|search|laptops?|phones?|products?|tablets?|headphones?|shoes|books?|earbuds?)\b/i.test(
        product,
      ))
  // Comparing policies, warranties or membership benefits is a local lookup.
  const policyComparison =
    /\b(?:compare|recommend|suggest|buy|show|find)\s+(?:(?:the|your|our|these|different|two|a|an)\s+)*(?:return|refund|polic|warrant|membership|shipping|delivery|company|employee|benefit|reimbursement)/i.test(
      product,
    )
  return {
    product: !policyComparison && (shoppingAction.test(product) || hasShoppingPart) ? product : '',
    policy: q,
  }
}
