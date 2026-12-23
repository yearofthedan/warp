import type { Expression } from 'typescript/ast';
import { isNonNullExpression, isParenthesizedExpression } from 'typescript/ast/is';

export const unwrap = (expression: Expression): Expression =>
  isParenthesizedExpression(expression) || isNonNullExpression(expression) ? unwrap(expression.expression) : expression;
