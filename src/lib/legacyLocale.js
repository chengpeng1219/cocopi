export function evaluateLegacyLocale(source, blockly) {
  let categories = {};
  const localeBlockly = new Proxy(blockly, {
    get(target, property) {
      if (property === 'Categories') return categories;
      const descriptor = Reflect.getOwnPropertyDescriptor(target, property);
      if (
        descriptor &&
        descriptor.configurable === false &&
        'value' in descriptor
      ) {
        return descriptor.value;
      }
      return Reflect.get(target, property, target);
    },
    set(target, property, value) {
      if (property === 'Categories') {
        categories = value;
        return true;
      }
      return Reflect.set(target, property, value, target);
    }
  });
  new Function('Blockly', 'goog', source)(localeBlockly, {
    provide() {},
    require() {}
  });
  return categories;
}
