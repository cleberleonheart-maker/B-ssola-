import React, { type ComponentProps } from 'react';
import { Modal as RNModal, StyleSheet, View } from 'react-native';
import ChristmasDecoration from './ChristmasDecoration';

type Props = ComponentProps<typeof RNModal>;

const ChristmasModal = ({ children, ...props }: Props) => (
  <RNModal {...props}>
    <View style={styles.root}>
      {children}
      <ChristmasDecoration />
    </View>
  </RNModal>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default ChristmasModal;
