# MoneyMind Local Financial Assistant Rules

MoneyMind's assistant works 100% locally with JavaScript rules and Firebase user data. It does not call any external assistant or language-model API.

## How It Works

1. The chat page loads the authenticated user's Firestore profile.
2. It loads the user's expense history from Firestore.
3. `js/financial-assistant.js` creates a financial context:
   - salary
   - other income
   - fixed expenses
   - loans
   - debts
   - savings goal
   - expenses by category
   - monthly balance
   - savings rate
   - debt-to-income ratio
   - biggest expense category
   - spending trend
   - financial health score
4. The user question is matched by Armenian, English, and translit keywords.
5. The assistant chooses the closest rule group and returns a personalized Armenian answer.

Every answer aims to include:

- a short diagnosis
- numbers from the user's own data
- practical advice
- one clear next action

## Rule Count

Current rules: **124**

## Rule Groups

### Savings

Examples:

- Savings rate below 5%
- Savings rate below 10%
- Savings rate between 10-20%
- Savings rate above 20%
- No savings goal
- Six-month forecast
- One-year forecast
- Emergency fund check
- Biggest category reduction impact

### Debts And Loans

Examples:

- No debt
- Low debt
- Medium debt
- High debt
- Critical debt
- Debt higher than monthly income
- Loans above income-safe ranges
- Debts with negative monthly balance
- Debt repayment advice
- Warning before taking new loan

### Expenses

Examples:

- Expenses higher than income
- Expenses above 80% of income
- Fixed expenses too high
- Food too high
- Transport too high
- Entertainment too high
- Shopping too high
- Bills too high
- Other category too high
- Biggest category warning
- Monthly spending increase
- Monthly spending decrease

### Goals

Examples:

- Months to goal
- Impossible goal due to negative balance
- Goal achieved
- Goal almost achieved
- Required monthly savings
- Required savings compared with current balance
- Long-term goal warning

### Car Purchase

Examples:

- Can buy car safely
- Cannot buy car due to negative balance
- Car budget recommendation
- Monthly maintenance warning
- Fuel and repair cost warning
- Debt burden warning before car purchase

### Rent

Examples:

- Safe rent amount
- Rent should not exceed 30-35% income
- Rent risk warning
- Fixed expense burden warning
- Utility cost reminder

### Big Purchase

Examples:

- Safe big purchase amount
- Warning if purchase destroys savings
- Suggest delaying purchase
- Emergency fund requirement
- Goal delay warning

### Financial Health

Examples:

- Excellent score
- Good score
- Average score
- Bad score
- Critical score
- Top problems
- Top actions
- Score improvement advice

### Budget

Examples:

- 50/30/20 budgeting
- Armenian realistic budgeting
- Recommended food budget
- Recommended transport budget
- Recommended entertainment budget
- Recommended savings budget
- Recommended debt payment budget

## Supported Question Types

### Armenian

- Ինչպե՞ս ավելի շատ խնայեմ
- Պարտքերս վտանգավո՞ր են
- Քանի՞ ամսում կհասնեմ նպատակիս
- Որտե՞ղ եմ ամենաշատը ծախսում
- Կարո՞ղ եմ մեքենա գնել
- Կարո՞ղ եմ տուն վարձել
- Գնահատիր ֆինանսական վիճակս
- Ի՞նչ ամսական բյուջե առաջարկես

### English

- how can I save
- debt risk
- goal
- expenses
- car
- rent
- budget
- balance

### Translit

- xnayel
- partq
- vark
- meqena
- npatak
- caxs
- gumar
- ashxatavardz

## Example Responses

### Savings

> Կարճ գնահատում․ խնայողությունը կախված է ամսական մնացորդից եւ ծախսերի կարգապահությունից։
> Ձեր խնայողության տոկոսը 14.0% է, ամսական հնարավոր խնայողությունը՝ 21 000 ֏։
> Առաջին թիրախը դարձրեք 10% խնայողության շեմը։
> Հաջորդ քայլ․ այս ամսվա համար ընտրեք մեկ կատեգորիա եւ կրճատեք այն կոնկրետ գումարով։

### Debt

> Կարճ գնահատում․ պարտքային ռիսկը չափվում է եկամտի նկատմամբ պարտքի տոկոսով։
> Ձեր ընդհանուր պարտքային բեռը 90 000 ֏ է, ինչը կազմում է եկամտի 30.0%-ը։
> Պարտքային բեռը մոտենում է ռիսկային գոտուն։
> Հաջորդ քայլ․ կազմեք պարտքերի ցանկ՝ տոկոսադրույքով եւ ժամկետով։

### Goal

> Կարճ գնահատում․ նպատակը հասանելի է, եթե պահեք ներկա խնայողական տեմպը։
> Ներկա տեմպով 1 000 000 ֏ նպատակին կհասնեք մոտ 8 ամսում։
> 6 ամսում կարող եք կուտակել 750 000 ֏։
> Հաջորդ քայլ․ սահմանեք ավտոմատ ամսական փոխանցում։

## Dashboard Insights

The dashboard uses the same rule engine to show:

- biggest financial problem
- best financial strength
- biggest expense category
- recommended monthly savings
- goal forecast
- debt warning
- budget suggestion

## Limitations

- The assistant is deterministic and rule-based. It does not generate open-ended reasoning like a hosted language model.
- It depends on the quality of the user's profile and expense data.
- `currentSavings` means estimated monthly available savings, not a real bank balance.
- It cannot know interest rates unless the app later adds fields for loan terms and APR.
- It provides educational financial guidance, not legal, tax, or investment advice.

## Safety

- No external assistant API is used.
- No assistant API key is required.
- User data stays in Firebase and local browser logic.
- Firestore Security Rules must still be deployed for production data protection.
